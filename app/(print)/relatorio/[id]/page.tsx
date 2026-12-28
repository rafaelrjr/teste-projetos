import { getProjectById } from '@/lib/actions/projetos';
import { getProjectYields } from '@/lib/data/yields';
import { summarizeYields, yieldLabel } from '@/lib/utils/yields';
import { formatDocument, formatPhone } from '@/lib/utils/masks';
import { getProjectChecklist } from '@/lib/actions/pendencias';
import { getOrganizationSettings } from '@/lib/actions/configuracoes';
import { getPublicLogoUrl } from '@/lib/utils/logo';
import { signReportPaths, fileKind, displayFileName } from '@/lib/utils/report-files';
import { parseReportOptions, REPORT_SECTIONS, type ReportSectionKey } from '@/lib/utils/report-sections';
import { ReportProgressProvider } from '@/components/relatorio/report-progress';
import { ReportToolbar } from '@/components/relatorio/report-toolbar';
import { AttachmentViewer } from '@/components/relatorio/attachment-viewer';
import { notFound } from 'next/navigation';
import { getVocabulary } from '@/lib/actions/vocabulario';
import { vocabLabels } from '@/lib/vocabulary';
import { summarizeFinance, percentOf } from '@/lib/utils/financeiro';
import { PRODUCT_NAME } from '@/lib/product';
import { GOAL_STATUS, MONTHS, goalPercent } from '@/lib/utils/metas';
import type {
  BudgetItem,
  Invoice,
  InvoiceItem,
  ProjectRequirement,
  ProjectPhoto,
  ProjectDocument,
  SupplierDocument,
  BankStatement,
  ProjectGoal,
  ProjectDisbursement,
} from '@/lib/types/projeto';

function formatCurrency(value: number) {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatDate(dateStr: string | null) {
  if (!dateStr) return '—';
  return new Date(dateStr + 'T00:00:00').toLocaleDateString('pt-BR');
}

const CONTEXT_LABEL: Record<string, string> = { antes: 'Antes', durante: 'Durante', depois: 'Depois', sem_contexto: '' };
const ACCOUNT_TYPE_LABEL: Record<string, string> = { corrente: 'Conta corrente', investimento: 'Conta investimento' };
const KIND_LABEL = { image: 'Imagem', pdf: 'PDF', other: 'Arquivo' } as const;

type UrlMap = Map<string, string>;

function sectionTitle(key: ReportSectionKey) {
  return REPORT_SECTIONS.find((s) => s.key === key)!.label;
}

function Section({ sectionKey, children }: { sectionKey: ReportSectionKey; children: React.ReactNode }) {
  return (
    <section className="mb-8">
      <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-gray-500">{sectionTitle(sectionKey)}</h2>
      {children}
    </section>
  );
}

// Arquivo anexado dentro do relatório completo: mostra a imagem/PDF, ou
// avisa quando não dá para mostrar (Word, ou link indisponível).
function Attachment({ path, name, label, urls }: { path: string | null | undefined; name: string; label?: string; urls: UrlMap }) {
  if (!path) return null;
  const kind = fileKind(name);
  const url = urls.get(path);

  if (kind === 'other') {
    return (
      <p className="mb-3 text-xs text-gray-500">
        {label ? `${label}: ` : ''}
        {name} — formato que não pode ser exibido no relatório (consulte o arquivo anexado ao projeto).
      </p>
    );
  }
  if (!url) {
    return (
      <p className="mb-3 text-xs text-status-danger">
        {label ? `${label}: ` : ''}
        {name} — arquivo indisponível no momento.
      </p>
    );
  }
  return <AttachmentViewer url={url} fileName={name} kind={kind} label={label} />;
}

function FileCell({ path, name }: { path: string | null | undefined; name?: string }) {
  if (!path) return <span className="text-gray-400">—</span>;
  const shown = name ?? displayFileName(path);
  return (
    <span>
      {shown} <span className="text-[10px] uppercase text-gray-400">({KIND_LABEL[fileKind(shown)]})</span>
    </span>
  );
}

export default async function RelatorioPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ modo?: string; secoes?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const { mode, sections } = parseReportOptions(query.modo, query.secoes);
  const has = (key: ReportSectionKey) => sections.includes(key);
  const completo = mode === 'completo';

  const project = await getProjectById(id).catch((err) => { console.error('Erro ao buscar projeto:', err); return null; });
  if (!project) notFound();

  const budgetItems = (project.budget_items ?? []) as BudgetItem[];
  const invoices = (project.invoices ?? []) as (Invoice & { invoice_items?: InvoiceItem[] })[];
  const requirements = (project.project_requirements ?? []) as ProjectRequirement[];
  const photos = [...((project.project_photos ?? []) as ProjectPhoto[])].sort((a, b) =>
    a.uploaded_at.localeCompare(b.uploaded_at)
  );
  const documents = (project.project_documents ?? []) as ProjectDocument[];
  const supplierDocs = (project.supplier_documents ?? []) as SupplierDocument[];
  const statements = (project.bank_statements ?? []) as BankStatement[];
  const yields = has('extratos') ? await getProjectYields(project.id) : [];
  const yieldTotal = summarizeYields(yields);
  const checklist = has('pendencias') ? await getProjectChecklist(project.id) : [];
  const orgSettings = await getOrganizationSettings().catch(() => null);
  const vocab = await getVocabulary();
  const SUPPLIER_DOC_TYPE_LABEL = vocabLabels(vocab, 'supplier_document_type');
  const BUDGET_CATEGORY_LABEL = vocabLabels(vocab, 'budget_category');
  const PROJECT_DOC_TYPE_LABEL = vocabLabels(vocab, 'document_type');
  const logoUrl = getPublicLogoUrl(orgSettings?.logo_path ?? null);

  const itemNameById = new Map(budgetItems.map((b) => [b.id, b.item_name]));

  // Quais arquivos vão ser exibidos DENTRO do relatório: as fotos (nos dois
  // formatos) e, no formato completo, também notas, comprovantes,
  // documentos de fornecedores, extratos e documentos-base.
  const targets: { path: string; name: string }[] = [];
  const addTarget = (path: string | null | undefined, name?: string) => {
    if (path) targets.push({ path, name: name ?? displayFileName(path) });
  };
  if (has('fotos')) photos.forEach((p) => addTarget(p.file_path));
  if (completo) {
    if (has('notas')) invoices.forEach((i) => { addTarget(i.file_path); addTarget(i.payment_proof_path); });
    if (has('fornecedores')) supplierDocs.forEach((d) => addTarget(d.file_path, d.file_name));
    if (has('extratos')) statements.forEach((s) => addTarget(s.file_path));
    if (has('extratos')) yields.forEach((y) => addTarget(y.file_path));
    if (has('documentos')) documents.forEach((d) => addTarget(d.file_path, d.file_name));
  }
  const urls = await signReportPaths(targets.map((t) => t.path));
  // Quantos arquivos o navegador precisa terminar de carregar antes de liberar a impressão.
  const expected = targets.filter((t) => fileKind(t.name) !== 'other' && urls.has(t.path)).length;

  const totalPlanned = budgetItems.reduce((sum, i) => sum + i.quantity_planned * i.unit_value_planned, 0);
  const totalExecuted = budgetItems.reduce((sum, i) => sum + i.total_value_executed, 0);
  const executionPct = percentOf(totalExecuted, project.approved_value);
  const fin = summarizeFinance(budgetItems, invoices);

  const supplierDocsBySupplier = new Map<string, SupplierDocument[]>();
  for (const d of supplierDocs) {
    const list = supplierDocsBySupplier.get(d.supplier_name) ?? [];
    list.push(d);
    supplierDocsBySupplier.set(d.supplier_name, list);
  }

  function invoiceItemsText(inv: { invoice_items?: InvoiceItem[] }) {
    const list = (inv.invoice_items ?? []).map((it) => `${it.quantity}× ${itemNameById.get(it.budget_item_id) ?? 'Item removido'}`);
    return list.length > 0 ? list.join('; ') : '—';
  }

  return (
    <ReportProgressProvider key={`${mode}|${sections.join(',')}`} expected={expected}>
      <ReportToolbar projectId={project.id} selectedSections={sections} mode={mode} />
      <style>{'@page { size: A4; margin: 0; }'}</style>

      <div className="mx-auto max-w-3xl bg-white p-8 print:p-0 print:px-[14mm]">
        <table className="w-full border-collapse">
          <thead className="hidden print:table-header-group"><tr><td className="h-[14mm] p-0" /></tr></thead>
          <tfoot className="hidden print:table-footer-group"><tr><td className="h-[14mm] p-0" /></tr></tfoot>
          <tbody><tr><td className="p-0 align-top">
        <header className="mb-8 border-b border-gray-200 pb-6">
          <div className="mb-4 flex items-center gap-3">
            {logoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoUrl} alt="Logo" className="h-12 w-12 object-contain" />
            )}
            <div>
              <p className="text-sm font-bold text-gray-900">{orgSettings?.company_name ?? 'Instituição'}</p>
              {orgSettings?.cnpj && <p className="text-xs text-gray-400">CNPJ: {formatDocument(orgSettings.cnpj)}</p>}
              {orgSettings?.address && <p className="text-xs text-gray-400">{orgSettings.address}</p>}
            </div>
          </div>
          <p className="text-xs uppercase tracking-wide text-gray-400">
            Relatório de Execução — {completo ? 'versão completa' : 'versão resumida'}
          </p>
          <h1 className="mt-1 text-2xl font-bold text-gray-900">
            {project.code} — {project.title}
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            {(project.funding_sources as { name: string } | null)?.name ?? 'Sem fonte de recurso'}
            {project.granting_partner ? ` · ${project.granting_partner}` : ''}
            {project.parliamentary_amendment_number ? ` · Emenda nº ${project.parliamentary_amendment_number}` : ''}
          </p>
          <p className="mt-1 text-xs text-gray-400">
            Emitido em {new Date().toLocaleDateString('pt-BR')} · Status:{' '}
            {(project.project_statuses as { name: string } | null)?.name ?? 'Sem status'}
          </p>
        </header>

        {has('resumo') && (
          <Section sectionKey="resumo">
            <div className="mb-4 text-sm">
              <p className="text-gray-400">Objeto</p>
              <p className="mt-0.5 text-gray-800">{project.object ?? '—'}</p>
            </div>
            <div className="grid grid-cols-3 gap-6 text-sm">
              <div><p className="text-gray-400">Vigência</p><p className="mt-0.5 text-gray-800">{formatDate(project.start_date)} a {formatDate(project.end_date)}</p></div>
              <div><p className="text-gray-400">Valor aprovado</p><p className="mt-0.5 font-semibold text-gray-800">{formatCurrency(project.approved_value)}</p></div>
              <div><p className="text-gray-400">Valor executado</p><p className="mt-0.5 font-semibold text-gray-800">{formatCurrency(totalExecuted)} ({executionPct}%)</p></div>
              <div><p className="text-gray-400">Pago</p><p className="mt-0.5 font-semibold text-gray-800">{formatCurrency(fin.paid)}</p></div>
              <div><p className="text-gray-400">A pagar</p><p className="mt-0.5 font-semibold text-gray-800">{formatCurrency(fin.pending)}</p></div>
              <div><p className="text-gray-400">Saldo</p><p className="mt-0.5 font-semibold text-gray-800">{formatCurrency(project.approved_value - totalExecuted)}</p></div>
            </div>
          </Section>
        )}

        {has('plano') && (
          <Section sectionKey="plano">
            {(() => {
              const p = project as unknown as Record<string, string | number | null | undefined>;
              const goals = ((project.project_goals ?? []) as ProjectGoal[]).slice().sort((a, b) => a.number - b.number);
              const disb = ((project.project_disbursements ?? []) as ProjectDisbursement[]).slice().sort((a, b) => a.year * 12 + a.month - (b.year * 12 + b.month));
              const texts: [string, string | number | null | undefined][] = [
                ['Justificativa', p.justification],
                ['Objetivo geral', p.general_objective],
                ['Objetivos específicos', p.specific_objectives],
                ['Público-alvo', [p.target_audience, p.beneficiaries_planned ? `Beneficiários previstos: ${p.beneficiaries_planned}` : ''].filter(Boolean).join(' — ')],
                ['Local de execução', p.execution_location],
                ['Resultados esperados', p.expected_results],
                ['Monitoramento e avaliação', p.monitoring_methods],
              ];
              const filled = texts.filter(([, v]) => v && String(v).trim());
              return (
                <>
                  {filled.length === 0 && goals.length === 0 && <p className="text-sm text-gray-400">Plano de trabalho ainda não preenchido.</p>}
                  {filled.map(([k, v]) => (
                    <div key={k} className="mb-3 text-sm">
                      <p className="text-gray-400">{k}</p>
                      <p className="mt-0.5 whitespace-pre-line text-gray-800">{String(v)}</p>
                    </div>
                  ))}
                  {goals.length > 0 && (
                    <div className="mb-4 overflow-x-auto">
                      <table className="w-full min-w-[500px] border-collapse text-sm">
                        <thead>
                          <tr className="border-b border-gray-300 text-left text-xs text-gray-500">
                            <th className="py-1.5 pr-2">Meta</th><th className="pr-2">Indicador</th><th className="pr-2 text-right">Previsto</th><th className="pr-2 text-right">Realizado</th><th className="pr-2 text-right">%</th><th>Situação</th>
                          </tr>
                        </thead>
                        <tbody>
                          {goals.map((g) => (
                            <tr key={g.id} className="border-b border-gray-100 align-top">
                              <td className="py-1.5 pr-2">{g.number}. {g.description}{g.result_notes ? <span className="block text-xs text-gray-500">{g.result_notes}</span> : null}</td>
                              <td className="pr-2 text-gray-600">{g.physical_indicator ?? '—'}</td>
                              <td className="pr-2 text-right tabular-nums">{Number(g.quantity_planned).toLocaleString('pt-BR')}{g.unit ? ` ${g.unit}` : ''}</td>
                              <td className="pr-2 text-right tabular-nums">{Number(g.quantity_achieved).toLocaleString('pt-BR')}</td>
                              <td className="pr-2 text-right tabular-nums">{goalPercent(g)}%</td>
                              <td>{GOAL_STATUS[g.status]}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {disb.length > 0 && (
                    <div className="text-sm">
                      <p className="mb-1 text-gray-400">Cronograma de desembolso</p>
                      {disb.map((d) => (
                        <p key={d.id} className="text-gray-800">
                          <span className="capitalize">{MONTHS[d.month - 1]}</span>/{d.year}: {formatCurrency(Number(d.value_grantor))}
                          {Number(d.value_counterpart) > 0 ? ` + contrapartida ${formatCurrency(Number(d.value_counterpart))}` : ''} — {d.received ? 'recebido' : 'previsto'}
                        </p>
                      ))}
                    </div>
                  )}
                </>
              );
            })()}
          </Section>
        )}

        {has('orcamento') && (
          <Section sectionKey="orcamento">
            <div className="overflow-x-auto"><table className="w-full min-w-[500px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-gray-300 text-left text-xs uppercase text-gray-400">
                  <th className="py-2">Item</th>
                  <th className="py-2">Categoria</th>
                  <th className="py-2 text-right">Qtd. prevista</th>
                  <th className="py-2 text-right">Valor previsto</th>
                  <th className="py-2 text-right">Qtd. executada</th>
                  <th className="py-2 text-right">Valor executado</th>
                </tr>
              </thead>
              <tbody>
                {budgetItems.map((item) => (
                  <tr key={item.id} className="border-b border-gray-100">
                    <td className="py-2">{item.item_name}</td>
                    <td className="py-2 text-gray-500">{BUDGET_CATEGORY_LABEL[item.category] ?? item.category}</td>
                    <td className="py-2 text-right">{item.quantity_planned}</td>
                    <td className="py-2 text-right">{formatCurrency(item.quantity_planned * item.unit_value_planned)}</td>
                    <td className="py-2 text-right">{item.quantity_executed}</td>
                    <td className="py-2 text-right">{formatCurrency(item.total_value_executed)}</td>
                  </tr>
                ))}
                {budgetItems.length === 0 && (
                  <tr><td colSpan={6} className="py-3 text-center text-gray-400">Nenhum item de orçamento cadastrado.</td></tr>
                )}
              </tbody>
              <tfoot>
                <tr className="font-semibold">
                  <td className="py-2" colSpan={3}>Total</td>
                  <td className="py-2 text-right">{formatCurrency(totalPlanned)}</td>
                  <td className="py-2"></td>
                  <td className="py-2 text-right">{formatCurrency(totalExecuted)}</td>
                </tr>
              </tfoot>
            </table>
            </div>
          </Section>
        )}

        {has('notas') && (
          <Section sectionKey="notas">
            <div className="overflow-x-auto"><table className="w-full min-w-[500px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-gray-300 text-left text-xs uppercase text-gray-400">
                  <th className="py-2">Fornecedor</th>
                  <th className="py-2">NF</th>
                  <th className="py-2">Emissão</th>
                  <th className="py-2">Itens</th>
                  <th className="py-2 text-right">Valor</th>
                  <th className="py-2">Pagamento</th>
                  {!completo && <th className="py-2">Arquivos</th>}
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => (
                  <tr key={inv.id} className="border-b border-gray-100 align-top">
                    <td className="py-2">{inv.supplier_name}</td>
                    <td className="py-2">{inv.invoice_number ?? '—'}</td>
                    <td className="py-2">{formatDate(inv.issue_date)}</td>
                    <td className="py-2 text-xs text-gray-600">{invoiceItemsText(inv)}</td>
                    <td className="py-2 text-right">{formatCurrency(inv.value)}</td>
                    <td className="py-2">{inv.payment_status === 'pago' ? `Pago em ${formatDate(inv.payment_date)}` : 'Pendente'}</td>
                    {!completo && (
                      <td className="py-2 text-xs text-gray-600">
                        <p>NF: <FileCell path={inv.file_path} /></p>
                        <p>Comprovante: <FileCell path={inv.payment_proof_path} /></p>
                      </td>
                    )}
                  </tr>
                ))}
                {invoices.length === 0 && (
                  <tr><td colSpan={completo ? 6 : 7} className="py-3 text-center text-gray-400">Nenhuma nota fiscal cadastrada.</td></tr>
                )}
              </tbody>
            </table>
            </div>

            {completo &&
              invoices.map((inv) => (
                <div key={inv.id} className="mt-6">
                  <h3 className="mb-2 text-sm font-semibold text-gray-800">
                    NF {inv.invoice_number ?? 's/n'} — {inv.supplier_name} — {formatCurrency(inv.value)}
                  </h3>
                  {inv.file_path ? (
                    <Attachment path={inv.file_path} name={displayFileName(inv.file_path)} label="Nota fiscal" urls={urls} />
                  ) : (
                    <p className="mb-3 text-xs text-gray-400">Arquivo da nota fiscal não anexado.</p>
                  )}
                  {inv.payment_proof_path ? (
                    <Attachment
                      path={inv.payment_proof_path}
                      name={displayFileName(inv.payment_proof_path)}
                      label="Comprovante de pagamento"
                      urls={urls}
                    />
                  ) : (
                    inv.payment_status === 'pago' && (
                      <p className="mb-3 text-xs text-gray-400">Comprovante de pagamento não anexado.</p>
                    )
                  )}
                </div>
              ))}
          </Section>
        )}

        {has('fornecedores') && (
          <Section sectionKey="fornecedores">
            {supplierDocs.length === 0 && <p className="text-sm text-gray-400">Nenhum documento de fornecedor anexado.</p>}
            {Array.from(supplierDocsBySupplier.entries()).map(([supplierName, docs]) => (
              <div key={supplierName} className="mb-5">
                <h3 className="mb-1.5 text-sm font-semibold text-gray-800">{supplierName}</h3>
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-gray-300 text-left text-xs uppercase text-gray-400">
                      <th className="py-1.5">Documento</th>
                      <th className="py-1.5">Arquivo</th>
                      <th className="py-1.5">Referente ao item</th>
                    </tr>
                  </thead>
                  <tbody>
                    {docs.map((d) => (
                      <tr key={d.id} className="border-b border-gray-100">
                        <td className="py-1.5">{SUPPLIER_DOC_TYPE_LABEL[d.doc_type] ?? d.doc_type}</td>
                        <td className="py-1.5 text-xs text-gray-600"><FileCell path={d.file_path} name={d.file_name} /></td>
                        <td className="py-1.5 text-xs text-gray-600">
                          {d.budget_item_id ? itemNameById.get(d.budget_item_id) ?? '—' : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {completo && (
                  <div className="mt-3">
                    {docs.map((d) => (
                      <Attachment
                        key={d.id}
                        path={d.file_path}
                        name={d.file_name}
                        label={`${SUPPLIER_DOC_TYPE_LABEL[d.doc_type] ?? d.doc_type} — ${supplierName}`}
                        urls={urls}
                      />
                    ))}
                  </div>
                )}
              </div>
            ))}
          </Section>
        )}

        {has('fotos') && (
          <Section sectionKey="fotos">
            {photos.length === 0 && <p className="text-sm text-gray-400">Nenhuma foto anexada.</p>}
            <div className={completo ? 'grid grid-cols-2 gap-4' : 'grid grid-cols-3 gap-3 sm:grid-cols-4'}>
              {photos.map((p) => {
                const itemNames = (p.budget_item_ids ?? []).map((i) => itemNameById.get(i)).filter(Boolean).join(', ');
                const contextLabel = CONTEXT_LABEL[p.context];
                const url = urls.get(p.file_path);
                return (
                  <figure key={p.id} className="break-inside-avoid">
                    {url ? (
                      <AttachmentViewer
                        url={url}
                        fileName={displayFileName(p.file_path)}
                        kind="image"
                        showCaption={false}
                        imgClassName={
                          completo
                            ? 'mx-auto max-h-[105mm] w-auto max-w-full rounded border border-gray-200 object-contain'
                            : 'h-28 w-full rounded border border-gray-200 object-cover'
                        }
                      />
                    ) : (
                      <p className="text-xs text-status-danger">Foto indisponível no momento.</p>
                    )}
                    <figcaption className="mt-0.5 text-[11px] leading-tight text-gray-500">
                      {contextLabel && <span className="font-medium">{contextLabel}</span>}
                      {contextLabel && (itemNames || p.caption) ? ' — ' : ''}
                      {itemNames}
                      {itemNames && p.caption ? ' — ' : ''}
                      {p.caption}
                    </figcaption>
                  </figure>
                );
              })}
            </div>
          </Section>
        )}

        {has('extratos') && (
          <Section sectionKey="extratos">
            {statements.length === 0 && <p className="text-sm text-gray-400">Nenhum extrato anexado.</p>}
            {statements.length > 0 && (
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-gray-300 text-left text-xs uppercase text-gray-400">
                    <th className="py-1.5">Conta</th>
                    <th className="py-1.5">Banco / agência / conta</th>
                    <th className="py-1.5">Período</th>
                    <th className="py-1.5">Arquivo</th>
                  </tr>
                </thead>
                <tbody>
                  {statements.map((s) => (
                    <tr key={s.id} className="border-b border-gray-100">
                      <td className="py-1.5">{ACCOUNT_TYPE_LABEL[s.account_type] ?? s.account_type}</td>
                      <td className="py-1.5 text-xs text-gray-600">
                        {[s.bank_name, s.agency ? `Ag. ${s.agency}` : null, s.account_number ? `Conta ${s.account_number}` : null]
                          .filter(Boolean)
                          .join(' · ') || '—'}
                      </td>
                      <td className="py-1.5 text-xs text-gray-600">
                        {s.period_start && s.period_end ? `${formatDate(s.period_start)} a ${formatDate(s.period_end)}` : '—'}
                      </td>
                      <td className="py-1.5 text-xs text-gray-600"><FileCell path={s.file_path} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {completo && (
              <div className="mt-4">
                {statements.map((s) => (
                  <Attachment
                    key={s.id}
                    path={s.file_path}
                    name={s.file_path ? displayFileName(s.file_path) : ''}
                    label={`Extrato — ${ACCOUNT_TYPE_LABEL[s.account_type] ?? s.account_type}`}
                    urls={urls}
                  />
                ))}
              </div>
            )}
            {yields.length > 0 && (
              <div className="mt-4">
                <p className="mb-1 text-sm font-semibold text-gray-900">
                  Rendimentos e devoluções — rendeu {yieldTotal.earned.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}, devolvido {yieldTotal.returned.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                </p>
                <table className="w-full border-collapse text-sm">
                  <tbody>
                    {yields.map((y) => (
                      <tr key={y.id} className="border-b border-gray-100">
                        <td className="py-1.5">{formatDate(y.movement_date)}</td>
                        <td className="py-1.5">{yieldLabel(y)}{y.description ? ` — ${y.description}` : ''}</td>
                        <td className="py-1.5 text-right">{Number(y.amount).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</td>
                        <td className="py-1.5 pl-2 text-xs text-gray-600"><FileCell path={y.file_path} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {completo && yields.map((y) => (
                  <Attachment key={y.id} path={y.file_path} name={y.file_path ? displayFileName(y.file_path) : ''} label={`Comprovante — ${yieldLabel(y)}`} urls={urls} />
                ))}
              </div>
            )}
          </Section>
        )}

        {has('requisitos') && (
          <Section sectionKey="requisitos">
            <ul className="space-y-1.5 text-sm">
              {requirements.map((req) => (
                <li key={req.id} className="flex justify-between border-b border-gray-100 py-1.5">
                  <span>{req.description} {req.source_reference && <span className="text-xs text-gray-400">({req.source_reference})</span>}</span>
                  <span className="text-xs font-medium">
                    {req.status === 'atendido' ? '✓ Atendido' : req.status === 'nao_aplicavel' ? 'N/A' : '✗ Pendente'}
                  </span>
                </li>
              ))}
              {requirements.length === 0 && <li className="text-gray-400">Nenhum requisito cadastrado.</li>}
            </ul>
          </Section>
        )}

        {has('pendencias') && (
          <Section sectionKey="pendencias">
            <ul className="space-y-1 text-sm">
              {checklist.map((p) => (
                <li key={p.id}>• {p.description}</li>
              ))}
              {checklist.length === 0 && <li className="text-gray-400">Nenhuma pendência identificada.</li>}
            </ul>
          </Section>
        )}

        {has('documentos') && (
          <Section sectionKey="documentos">
            {documents.length === 0 && <p className="text-sm text-gray-400">Nenhum documento-base anexado.</p>}
            {documents.length > 0 && (
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-gray-300 text-left text-xs uppercase text-gray-400">
                    <th className="py-1.5">Tipo</th>
                    <th className="py-1.5">Arquivo</th>
                    <th className="py-1.5">Observações</th>
                  </tr>
                </thead>
                <tbody>
                  {documents.map((d) => (
                    <tr key={d.id} className="border-b border-gray-100">
                      <td className="py-1.5">{PROJECT_DOC_TYPE_LABEL[d.doc_type] ?? d.doc_type}</td>
                      <td className="py-1.5 text-xs text-gray-600"><FileCell path={d.file_path} name={d.file_name} /></td>
                      <td className="py-1.5 text-xs text-gray-600">{d.notes ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {completo && (
              <div className="mt-4">
                {documents.map((d) => (
                  <Attachment
                    key={d.id}
                    path={d.file_path}
                    name={d.file_name}
                    label={PROJECT_DOC_TYPE_LABEL[d.doc_type] ?? d.doc_type}
                    urls={urls}
                  />
                ))}
              </div>
            )}
          </Section>
        )}

        <footer className="mt-10 border-t border-gray-200 pt-4 text-xs text-gray-400">
          Relatório gerado automaticamente pelo {PRODUCT_NAME} — {orgSettings?.company_name ?? 'Instituição'}. Revise as
          informações antes de anexar à prestação de contas oficial.
        </footer>
          </td></tr></tbody>
        </table>
      </div>
    </ReportProgressProvider>
  );
}
