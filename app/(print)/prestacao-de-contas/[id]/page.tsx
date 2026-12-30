import { notFound } from 'next/navigation';
import { getSigefData } from '@/lib/data/sigef';
import { CHECKLIST, ANSWER_LABEL, STAGE_LABEL, assetPlace, inPeriod, isStage, type Source, type Stage } from '@/lib/prestacao/sigef';
import { SigefPanel, type SystemFile } from '@/components/prestacao/sigef-panel';
import { displayFileName } from '@/lib/utils/report-files';
import { getProjectYields } from '@/lib/data/yields';
import { summarizeYields, yieldLabel } from '@/lib/utils/yields';
import { formatDocument, formatPhone } from '@/lib/utils/masks';
import { getProjectById } from '@/lib/actions/projetos';
import { getOrganizationSettings } from '@/lib/actions/configuracoes';
import { getVocabulary } from '@/lib/actions/vocabulario';
import { vocabLabels, customFieldRows } from '@/lib/vocabulary';
import { getPublicLogoUrl } from '@/lib/utils/logo';
import { signReportPaths, fileKind } from '@/lib/utils/report-files';
import { summarizeFinance, percentOf } from '@/lib/utils/financeiro';
import { TEMPLATES, CHECKLISTS, isTemplateKey, resolveTemplate, type DocKey } from '@/lib/utils/report-templates';
import { GOAL_STATUS, MONTHS, goalPercent } from '@/lib/utils/metas';
import { PRODUCT_NAME } from '@/lib/product';
import { getEntitlements } from '@/lib/billing/entitlements';
import { hasFeature } from '@/lib/billing/features';
import { UpgradeNotice } from '@/components/billing/upgrade-notice';
import { PrestacaoToolbar } from '@/components/prestacao/prestacao-toolbar';
import { EditableBlock, EditableCell, AiScope } from '@/components/prestacao/editable-block';
import { PhotoFrame } from '@/components/prestacao/photo-frame';
import type { BankStatement, BudgetItem, Invoice, InvoiceItem, ProjectDisbursement, ProjectGoal, ProjectPhoto, SupplierDocument } from '@/lib/types/projeto';

const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 3 });
const date = (d: string | null) => (d ? new Date(d + 'T00:00:00').toLocaleDateString('pt-BR') : '—');

// Na impressão a margem da página é zero (assim o navegador não escreve data, hora e endereço
// do site no topo e no rodapé); o espaço de 15 mm no alto e embaixo de CADA página vem da
// tabela abaixo, cujo cabeçalho e rodapé vazios se repetem em todas as páginas.
function Doc({ title, projectId, children }: { title: string; projectId: string; children: React.ReactNode }) {
  return (
    <article className="mx-auto mb-6 max-w-4xl break-after-page bg-white px-10 py-8 shadow-sm print:mb-0 print:p-0 print:px-[18mm] print:shadow-none">
      <AiScope projectId={projectId} doc={title}>
        <table className="w-full border-collapse">
          <thead className="hidden print:table-header-group"><tr><td className="h-[15mm] p-0" /></tr></thead>
          <tfoot className="hidden print:table-footer-group"><tr><td className="h-[15mm] p-0" /></tr></tfoot>
          <tbody>
            <tr>
              <td className="p-0 align-top">
                <h1 className="mb-4 border-b border-gray-300 pb-2 text-center text-base font-bold uppercase text-gray-900">{title}</h1>
                {children}
              </td>
            </tr>
          </tbody>
        </table>
      </AiScope>
    </article>
  );
}

function H({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-2 mt-5 text-sm font-bold text-gray-900">{children}</h2>;
}

function KV({ rows }: { rows: [string, string | null | undefined][] }) {
  return (
    <table className="mb-3 w-full text-sm">
      <tbody>
        {rows.map(([k, v]) => (
          <tr key={k} className="border-b border-gray-100 align-top">
            <td className="w-1/3 py-1 pr-3 font-medium text-gray-600">{k}</td>
            <td className="py-1 text-gray-900">{v && v.trim() ? v : '—'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Signature({ org }: { org: string }) {
  return (
    <div className="mt-10 text-center text-sm text-gray-900">
      <p className="mb-10">Local e data: ______________________, ____ de ______________ de ______</p>
      <p>_______________________________________</p>
      <p className="font-medium">Representante legal</p>
      <p className="text-gray-600">{org}</p>
    </div>
  );
}

export default async function PrestacaoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ modelo?: string; docs?: string; etapa?: string }>;
}) {
  const { id } = await params;
  const q = await searchParams;
  if (!hasFeature(await getEntitlements(), 'templates')) return <UpgradeNotice feature="Modelos de prestação de contas" backHref={`/projetos/${id}`} />;
  const project = await getProjectById(id).catch(() => null);
  if (!project) notFound();

  const fs = project.funding_sources as { name: string; report_template?: string | null } | null;
  const template = isTemplateKey(q.modelo) ? q.modelo : resolveTemplate(fs?.report_template, fs?.name);
  const tplDocs = TEMPLATES[template].docs;
  const asked = (q.docs ?? '').split(',').filter((d): d is DocKey => (tplDocs as string[]).includes(d));
  // SIGEF: a prestação parcial ou final escolhe os documentos e, na parcial, o período.
  const stage: Stage | null = template === 'estadual' && isStage(q.etapa) ? q.etapa : null;
  const stageDocs: Record<Stage, DocKey[]> = {
    parcial: ['oficio', 'relatorio_parcial', 'comprovante_despesas', 'relacao_pagamentos', 'bens', 'fotografico', 'checklist'],
    final: ['oficio', 'execucao_objeto', 'execucao_financeira', 'comprovante_despesas', 'relacao_pagamentos', 'bens', 'final', 'resultados', 'fotografico', 'declaracao', 'checklist'],
  };
  const wanted = stage ? stageDocs[stage] : tplDocs.filter((d) => d !== 'relatorio_parcial');
  const docs: DocKey[] = tplDocs.filter((d) => (asked.length ? asked.includes(d) : wanted.includes(d)));
  const sigef = template === 'estadual' ? await getSigefData(id) : null;
  const filing = sigef?.filings.find((f) => f.stage === stage) ?? null;
  const [from, to] = stage === 'parcial' ? [filing?.period_start, filing?.period_end] : [null, null];
  const has = (d: DocKey) => docs.includes(d);

  const org = await getOrganizationSettings().catch(() => null);
  const vocab = await getVocabulary();
  const termLabels = vocabLabels(vocab, 'term_type');
  const catLabels = vocabLabels(vocab, 'budget_category');
  const orgName = org?.company_name ?? 'Instituição';
  const logoUrl = getPublicLogoUrl(org?.logo_path ?? null);

  const budgetItems = ((project.budget_items ?? []) as BudgetItem[]).slice().sort((a, b) => a.item_name.localeCompare(b.item_name));
  const allInvoices = (project.invoices ?? []) as (Invoice & { invoice_items?: InvoiceItem[] })[];
  const invoices = allInvoices
    .filter((i) => inPeriod(i.issue_date, from, to))
    .sort((a, b) => (a.issue_date ?? '').localeCompare(b.issue_date ?? ''));
  const photos = ((project.project_photos ?? []) as ProjectPhoto[]).slice().sort((a, b) => a.uploaded_at.localeCompare(b.uploaded_at));
  const goals = ((project.project_goals ?? []) as ProjectGoal[]).slice().sort((a, b) => a.number - b.number);
  const disbursements = ((project.project_disbursements ?? []) as ProjectDisbursement[]).slice().sort((a, b) => a.year * 12 + a.month - (b.year * 12 + b.month));
  const allStatements = (project.bank_statements ?? []) as BankStatement[];
  // Extrato entra quando o período dele cruza o período da prestação.
  const bankStatements = allStatements.filter((s) => (!from || !s.period_end || s.period_end >= from) && (!to || !s.period_start || s.period_start <= to));
  const allYields = await getProjectYields(project.id);
  const yields = allYields.filter((y) => inPeriod(y.movement_date, from, to));
  const yieldTotal = summarizeYields(yields);
  const supplierDocs = (project.supplier_documents ?? []) as SupplierDocument[];
  const itemName = new Map(budgetItems.map((b) => [b.id, b]));
  const fin = summarizeFinance(budgetItems, invoices);

  const photoUrls = has('fotografico')
    ? await signReportPaths(photos.filter((p) => fileKind(p.file_path) === 'image').map((p) => p.file_path))
    : new Map<string, string>();

  const approved = Number(project.approved_value ?? 0);
  const counterpart = Number(project.counterpart_value ?? 0);
  const spent = invoices.reduce((s, i) => s + Number(i.value), 0);
  const termType = project.term_type ? termLabels[project.term_type] ?? project.term_type : null;
  const period = `${date(project.start_date)} a ${date(project.end_date)}`;
  const instrument = [termType, project.term_number ? `nº ${project.term_number}` : null].filter(Boolean).join(' ');
  const executedPct = percentOf(fin.executed, fin.planned);

  const assets = sigef?.assets ?? [];

  // Arquivos que já estão no sistema, para cada item do checklist oficial.
  const statementFiles = (type: string, list: BankStatement[]): SystemFile[] =>
    list.filter((s) => s.account_type === type && s.file_path).map((s) => ({ path: s.file_path!, label: `${date(s.period_start)} a ${date(s.period_end)} — ${displayFileName(s.file_path!)}` }));
  const systemFor = (st: Stage): Partial<Record<Source, SystemFile[]>> => {
    const f = sigef?.filings.find((x) => x.stage === st);
    const [a, b] = st === 'parcial' ? [f?.period_start, f?.period_end] : [null, null];
    const inv = allInvoices.filter((i) => inPeriod(i.issue_date, a, b));
    const stm = allStatements.filter((s) => (!a || !s.period_end || s.period_end >= a) && (!b || !s.period_start || s.period_start <= b));
    const nf = (i: Invoice) => `NF ${i.invoice_number ?? 's/nº'} — ${i.supplier_name}`;
    return {
      despesas: inv.filter((i) => i.file_path).map((i) => ({ path: i.file_path!, label: nf(i) })),
      pagamentos: inv.filter((i) => i.payment_proof_path).map((i) => ({ path: i.payment_proof_path!, label: nf(i) })),
      corrente: statementFiles('corrente', stm),
      aplicacao: statementFiles('investimento', stm),
      fotos: ((project.project_photos ?? []) as ProjectPhoto[]).map((p, n) => ({ path: p.file_path, label: p.caption || `Foto ${n + 1}` })),
      devolucoes: allYields.filter((y) => y.kind === 'devolucao' && y.file_path && inPeriod(y.movement_date, a, b)).map((y) => ({ path: y.file_path!, label: `${yieldLabel(y)} — ${money(Number(y.amount))}` })),
    };
  };
  const warnings: string[] = [];
  if (sigef) {
    const all = summarizeYields(allYields);
    const left = approved - allInvoices.reduce((s, i) => s + Number(i.value), 0) - all.returnedBalance;
    if (all.pending > 0) warnings.push(`Falta devolver ${money(all.pending)} de rendimentos.`);
    if (left > 0.005) warnings.push(`Saldo do recurso sem despesa lançada: ${money(left)}. O SIGEF pode exigir a devolução antes do envio: confira antes de encaminhar.`);
  }
  const stageTitle = stage ? STAGE_LABEL[stage].toLowerCase() : null;

  // Relatório parcial: usa sempre o período e o texto da prestação parcial.
  const partial = sigef?.filings.find((f) => f.stage === 'parcial') ?? null;
  const acquired = (() => {
    const qty = new Map<string, number>();
    for (const inv of allInvoices.filter((i) => inPeriod(i.issue_date, partial?.period_start, partial?.period_end))) {
      for (const it of inv.invoice_items ?? []) qty.set(it.budget_item_id, (qty.get(it.budget_item_id) ?? 0) + Number(it.quantity));
    }
    const rows = [...qty].flatMap(([itemId, quantity]) => {
      const item = itemName.get(itemId);
      return item ? [{ item, quantity }] : [];
    });
    // Se houver bens permanentes, o quadro lista só eles; senão, tudo o que foi comprado.
    const permanent = rows.filter((r) => r.item.category === 'permanente');
    return permanent.length ? permanent : rows;
  })();

  const identificacao = (
    <KV
      rows={[
        ['Título do projeto', project.title],
        ['Instrumento', instrument],
        ['Fonte de recurso', fs?.name],
        ['Concedente / parceiro', project.granting_partner],
        ['Processo nº', project.process_number],
        ['Emenda nº', project.parliamentary_amendment_number],
        ['Entidade', orgName],
        ['CNPJ', formatDocument(org?.cnpj)],
        ['Endereço', org?.address],
        ['Período de execução', period],
        ['Objeto', project.object],
        ...customFieldRows(vocab, (project as { custom_values?: Record<string, string> | null }).custom_values),
      ]}
    />
  );

  const goalsTable =
    goals.length === 0 ? (
      <p className="mb-2 text-sm text-gray-500">Nenhuma meta cadastrada no plano de trabalho do projeto. Cadastre na aba Plano de trabalho para esta tabela sair preenchida.</p>
    ) : (
      <table className="mb-2 w-full text-xs">
        <thead>
          <tr className="border-b border-gray-300 text-left text-gray-600">
            <th className="py-1">Meta</th><th>Indicador</th><th className="text-right">Previsto</th><th className="text-right">Realizado</th><th className="text-right">%</th><th className="pl-2">Situação</th>
          </tr>
        </thead>
        <tbody>
          {goals.map((g) => (
            <tr key={g.id} className="break-inside-avoid border-b border-gray-100 align-top">
              <td className="py-1 pr-2">
                {g.number}. {g.description}
                {g.result_notes && <span className="block text-gray-500">{g.result_notes}</span>}
                {g.verification_means && <span className="block text-gray-400">Verificação: {g.verification_means}</span>}
              </td>
              <td className="pr-2">{g.physical_indicator ?? '—'}</td>
              <td className="text-right">{num(g.quantity_planned)}{g.unit ? ` ${g.unit}` : ''}</td>
              <td className="text-right">{num(g.quantity_achieved)}</td>
              <td className="text-right">{goalPercent(g)}%</td>
              <td className="pl-2">{GOAL_STATUS[g.status]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );

  const byCategory = (() => {
    const m = new Map<string, { planned: number; executed: number }>();
    for (const b of budgetItems) {
      const k = catLabels[b.category] ?? b.category;
      const cur = m.get(k) ?? { planned: 0, executed: 0 };
      cur.planned += Number(b.quantity_planned) * Number(b.unit_value_planned);
      cur.executed += Number(b.total_value_executed);
      m.set(k, cur);
    }
    return [...m.entries()];
  })();

  const resumoFinanceiro = (
    <>
      <H>Resumo financeiro</H>
      <table className="w-full text-sm">
        <tbody>
          {[
            ['Entrada de recurso (valor aprovado)', money(approved)],
            ['Contrapartida', money(counterpart)],
            ['Rendimentos da aplicação', money(yieldTotal.earned)],
            ['Total de entradas', money(approved + counterpart + yieldTotal.earned)],
            ['Saídas (notas fiscais lançadas)', money(spent)],
            ['Devoluções ao financiador', money(yieldTotal.returned)],
            ['Saldo (entradas − notas − devoluções)', money(approved + counterpart + yieldTotal.earned - spent - yieldTotal.returned)],
          ].map(([k, v]) => (
            <tr key={k} className="border-b border-gray-100">
              <td className="py-1 text-gray-700">{k}</td>
              <td className="py-1 text-right font-medium text-gray-900">{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {yields.length > 0 && (
        <>
          <H>Rendimentos e devoluções</H>
          <table className="w-full text-xs">
            <tbody>
              {yields.map((y) => (
                <tr key={y.id} className="break-inside-avoid border-b border-gray-100 align-top">
                  <td className="py-1 pr-2">{date(y.movement_date)}</td>
                  <td className="pr-2">{yieldLabel(y)}{y.description ? <span className="block text-gray-500">{y.description}</span> : null}</td>
                  <td className="pr-2 text-gray-500">{y.file_path ? 'Comprovante anexo' : ''}</td>
                  <td className="text-right">{money(Number(y.amount))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {yieldTotal.pending > 0 && <p className="mt-1 text-xs font-medium text-gray-900">Rendimentos ainda a devolver: {money(yieldTotal.pending)}</p>}
        </>
      )}
      <p className="mt-2 text-xs text-gray-500">Tarifas bancárias e outras observações, se houver:</p>
      <EditableBlock placeholder="Ex.: Tarifa TED/DOC R$ ..." lines={2} />
    </>
  );

  return (
    <div>
      <PrestacaoToolbar key={`${template}-${stage}`} projectId={project.id} template={template} selected={docs} stage={stage} />
      <style>{`@page{size:A4;margin:0}.editable-block:empty:before{content:attr(data-placeholder);color:#9ca3af}@media print{.editable-block:empty{display:none}.editable-block:empty:before{content:''}}`}</style>

      <div className="px-4 py-6 print:p-0">
        <p className="mx-auto mb-4 max-w-4xl text-xs text-gray-500 print:hidden">
          Modelo: <strong>{TEMPLATES[template].label}</strong> — {TEMPLATES[template].description}
        </p>

        {sigef && !sigef.ready && (
          <p className="mx-auto mb-4 max-w-4xl rounded-xl bg-amber-50 p-3 text-sm text-amber-900 print:hidden">
            Para usar a prestação parcial e final, rode o arquivo Atualizacao-prestacao-sigef.sql no Supabase.
          </p>
        )}
        {sigef?.ready && (
          <SigefPanel projectId={project.id} termNumber={project.term_number ?? ''} initial={stage} filings={sigef.filings} answers={sigef.answers} files={sigef.files} assets={sigef.assets}
            system={{ parcial: systemFor('parcial'), final: systemFor('final') }} warnings={warnings} />
        )}

        {docs.length === 0 && <p className="text-center text-sm text-gray-500">Selecione ao menos um documento.</p>}

        {docs.map((d) => {
          const head = (
            <div className="mb-4 flex items-center gap-3 text-sm text-gray-700">
              {logoUrl && /* eslint-disable-next-line @next/next/no-img-element */ <img src={logoUrl} alt="" className="h-12 w-auto" />}
              <div>
                <p className="font-bold text-gray-900">{orgName}</p>
                {org?.cnpj && <p className="text-xs">CNPJ: {formatDocument(org.cnpj)}</p>}
              </div>
            </div>
          );

          if (d === 'relatorio_parcial')
            return (
              <Doc key={d} projectId={project.id} title="Relatório parcial de execução do objeto">
                {head}
                <p className="mb-3 text-sm font-medium text-gray-900">Organização da Sociedade Civil (OSC): {orgName}</p>
                <H>1. Identificação do projeto</H>
                <KV
                  rows={[
                    ['Título do projeto', project.title],
                    ['Instrumento', instrument],
                    ['Entidade executora', orgName],
                    ['CNPJ', formatDocument(org?.cnpj)],
                    ['Período de execução do projeto', period],
                    ...(partial?.period_start || partial?.period_end
                      ? [['Período desta prestação', `${date(partial.period_start)} a ${date(partial.period_end)}`] as [string, string]]
                      : []),
                    ['Objeto', project.object],
                  ]}
                />
                <H>2. Atividades realizadas para o cumprimento do objeto</H>
                {partial?.object_report
                  ? <p className="whitespace-pre-wrap text-sm text-gray-900">{partial.object_report}</p>
                  : <EditableBlock placeholder="Descreva as atividades realizadas no período (levantamento, orçamentos, compras, recebimento, instalação, atendimentos)." lines={6} />}
                <H>3. Bens e equipamentos adquiridos</H>
                {acquired.length === 0 ? (
                  <p className="text-sm text-gray-500">Nenhum item vinculado a notas fiscais no período.</p>
                ) : (
                  <table className="w-full text-xs">
                    <thead><tr className="border-b border-gray-300 text-left text-gray-600"><th className="py-1">Item</th><th className="text-right">Quantidade</th><th className="pl-3">Situação da execução</th></tr></thead>
                    <tbody>
                      {acquired.map(({ item, quantity }) => (
                        <tr key={item.id} className="break-inside-avoid border-b border-gray-100 align-top">
                          <td className="py-1 pr-2">{item.item_name}</td>
                          <td className="text-right">{num(quantity)} {item.unit ?? ''}</td>
                          <td className="pl-3"><EditableCell id={`situacao:${item.id}`} defaultText="Adquirido(s) e disponibilizado(s) na instituição" /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                <H>4. Comparativo entre metas propostas e resultados alcançados</H>
                {goals.length === 0 ? (
                  <p className="text-sm text-gray-500">Nenhuma meta cadastrada na aba Plano de trabalho do projeto.</p>
                ) : (
                  <table className="mb-2 w-full text-xs">
                    <thead><tr className="border-b border-gray-300 text-left text-gray-600"><th className="py-1">Meta proposta</th><th className="pl-3">Resultado alcançado</th><th className="pl-3">Situação</th></tr></thead>
                    <tbody>
                      {goals.map((g) => {
                        const full = Number(g.quantity_planned) > 0 && Number(g.quantity_achieved) >= Number(g.quantity_planned);
                        return (
                          <tr key={g.id} className="break-inside-avoid border-b border-gray-100 align-top">
                            <td className="py-1">{g.description}</td>
                            <td className="pl-3">{g.result_notes || (full ? 'Meta integralmente cumprida' : `Realizado ${num(g.quantity_achieved)} de ${num(g.quantity_planned)} ${g.unit ?? ''}`)}</td>
                            <td className="pl-3">{full ? 'Cumprida' : GOAL_STATUS[g.status]}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
                <EditableBlock placeholder="Justifique as metas ainda não atingidas, se houver." lines={2} />
                <H>5. Considerações finais</H>
                <EditableBlock placeholder="Considerações finais sobre a execução do objeto no período." lines={5} />
                <Signature org={orgName} />
              </Doc>
            );

          if (d === 'execucao_objeto')
            return (
              <Doc key={d} projectId={project.id} title={stage === 'parcial' ? 'Relatório parcial de execução do objeto' : 'Relatório de execução do objeto'}>
                {head}
                <H>1. Identificação</H>
                {identificacao}
                <H>2. Resumo do que foi executado no período</H>
                {filing?.object_report
                  ? <p className="whitespace-pre-wrap text-sm text-gray-900">{filing.object_report}</p>
                  : <EditableBlock placeholder="Descreva as ações realizadas no período, relacionando-as às metas do plano de trabalho." lines={8} />}
                <H>3. Comparativo entre metas previstas e realizadas</H>
                {goalsTable}
                <EditableBlock placeholder="Justifique as metas não cumpridas ou cumpridas parcialmente e informe as providências para corrigir." lines={3} />
                <H>4. Público atendido</H>
                <KV rows={[['Público-alvo previsto', project.target_audience as string | null], ['Beneficiários previstos', project.beneficiaries_planned ? num(Number(project.beneficiaries_planned)) : null], ['Local de execução', project.execution_location as string | null]]} />
                <EditableBlock placeholder="Quantidade e perfil das pessoas efetivamente atendidas (previsto × realizado)." lines={3} />
                <H>5. Avaliação dos resultados</H>
                <EditableBlock placeholder="Resultados alcançados em relação aos esperados e como foram verificados (listas de presença, fotos, registros)." lines={5} />
                <H>6. Dificuldades e providências</H>
                <EditableBlock placeholder="Dificuldades encontradas na execução e como foram superadas." lines={3} />
                <H>7. Execução do orçamento por categoria</H>
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-gray-300 text-left text-gray-600"><th className="py-1">Categoria</th><th className="text-right">Previsto</th><th className="text-right">Executado</th><th className="text-right">Saldo</th></tr>
                  </thead>
                  <tbody>
                    {byCategory.map(([k, v]) => (
                      <tr key={k} className="border-b border-gray-100"><td className="py-1">{k}</td><td className="text-right">{money(v.planned)}</td><td className="text-right">{money(v.executed)}</td><td className="text-right">{money(v.planned - v.executed)}</td></tr>
                    ))}
                    <tr className="font-bold"><td className="pt-2">Total</td><td className="text-right">{money(fin.planned)}</td><td className="text-right">{money(fin.executed)}</td><td className="text-right">{money(fin.planned - fin.executed)}</td></tr>
                  </tbody>
                </table>
                <Signature org={orgName} />
              </Doc>
            );

          if (d === 'execucao_financeira')
            return (
              <Doc key={d} projectId={project.id} title="Relatório de execução financeira">
                {head}
                <KV rows={[['Projeto', project.title], ['Instrumento', instrument], ['Período', period]]} />
                <H>Notas fiscais e documentos de despesa</H>
                {invoices.length === 0 && <p className="text-sm text-gray-500">Nenhuma nota fiscal lançada.</p>}
                {invoices.map((inv, n) => (
                  <div key={inv.id} className="mb-3 break-inside-avoid rounded border border-gray-200 p-2 text-sm">
                    <p className="font-medium text-gray-900">
                      {n + 1}. NF {inv.invoice_number ?? 's/nº'} — {date(inv.issue_date)} — {inv.supplier_name}
                      {inv.supplier_document ? ` (${formatDocument(inv.supplier_document)})` : ''}
                    </p>
                    {(inv.invoice_items ?? []).length > 0 && (
                      <table className="mt-1 w-full text-xs">
                        <thead>
                          <tr className="border-b border-gray-200 text-left text-gray-500">
                            <th className="py-0.5">Item</th><th className="text-right">Qtd</th><th className="text-right">Valor unit.</th><th className="text-right">Total</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(inv.invoice_items ?? []).map((it) => (
                            <tr key={it.id}>
                              <td className="py-0.5">{itemName.get(it.budget_item_id)?.item_name ?? '—'}</td>
                              <td className="text-right">{num(it.quantity)}</td>
                              <td className="text-right">{money(it.unit_value)}</td>
                              <td className="text-right">{money(it.total_value)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                    <p className="mt-1 text-right text-gray-900">
                      Total da nota: <strong>{money(Number(inv.value))}</strong>
                      {inv.payment_status === 'pago' ? ` — pago em ${date(inv.payment_date)}` : ' — a pagar'}
                    </p>
                  </div>
                ))}
                {resumoFinanceiro}
                <Signature org={orgName} />
              </Doc>
            );

          if (d === 'relacao_pagamentos') {
            const paid = invoices.filter((i) => i.payment_status === 'pago');
            const open = invoices.filter((i) => i.payment_status !== 'pago');
            const totalPaid = paid.reduce((t, i) => t + Number(i.value), 0);
            return (
              <Doc key={d} projectId={project.id} title="Relação de pagamentos">
                {head}
                <KV rows={[['Projeto', project.title], ['Instrumento', instrument], ['Período', period]]} />
                <H>Recursos recebidos</H>
                {disbursements.length === 0 ? (
                  <p className="text-sm text-gray-500">Nenhuma parcela cadastrada no cronograma de desembolso. Valor aprovado: {money(approved)}{counterpart > 0 ? `; contrapartida: ${money(counterpart)}` : ''}.</p>
                ) : (
                  <table className="w-full text-xs">
                    <thead><tr className="border-b border-gray-300 text-left text-gray-600"><th className="py-1">Mês</th><th className="text-right">Repasse</th><th className="text-right">Contrapartida</th><th className="pl-3">Situação</th></tr></thead>
                    <tbody>
                      {disbursements.map((x) => (
                        <tr key={x.id} className="border-b border-gray-100"><td className="py-1 capitalize">{MONTHS[x.month - 1]}/{x.year}</td><td className="text-right">{money(Number(x.value_grantor))}</td><td className="text-right">{money(Number(x.value_counterpart))}</td><td className="pl-3">{x.received ? 'Recebido' : 'Previsto'}</td></tr>
                      ))}
                    </tbody>
                  </table>
                )}
                <H>Pagamentos realizados</H>
                {paid.length === 0 ? (
                  <p className="text-sm text-gray-500">Nenhum pagamento registrado.</p>
                ) : (
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-gray-300 text-left text-gray-600">
                        <th className="py-1">Nº</th><th>Data</th><th>Fornecedor / CNPJ ou CPF</th><th>Documento</th><th>Descrição</th><th className="text-right">Valor</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paid.map((inv, n) => (
                        <tr key={inv.id} className="break-inside-avoid border-b border-gray-100 align-top">
                          <td className="py-1 pr-1">{n + 1}</td>
                          <td className="pr-2">{date(inv.payment_date)}</td>
                          <td className="pr-2">{inv.supplier_name}{inv.supplier_document ? <span className="block text-gray-500">{formatDocument(inv.supplier_document)}</span> : null}</td>
                          <td className="pr-2">NF {inv.invoice_number ?? 's/nº'}<span className="block text-gray-500">{date(inv.issue_date)}</span></td>
                          <td className="pr-2">{(inv.invoice_items ?? []).map((it) => itemName.get(it.budget_item_id)?.item_name).filter(Boolean).join('; ') || '—'}</td>
                          <td className="text-right">{money(Number(inv.value))}</td>
                        </tr>
                      ))}
                      <tr className="font-bold"><td colSpan={5} className="pt-2 text-right">Total pago</td><td className="pt-2 text-right">{money(totalPaid)}</td></tr>
                    </tbody>
                  </table>
                )}
                {open.length > 0 && (
                  <p className="mt-2 text-xs text-gray-500">Notas ainda sem pagamento registrado: {open.length} ({money(open.reduce((t, i) => t + Number(i.value), 0))}). Registre o pagamento no sistema antes de protocolar.</p>
                )}
                <H>Observações</H>
                <EditableBlock placeholder="Forma de pagamento (transferência, PIX), rendimentos, tarifas bancárias e devoluções, se houver." lines={3} />
                <Signature org={orgName} />
              </Doc>
            );
          }

          if (d === 'declaracao')
            return (
              <Doc key={d} projectId={project.id} title="Declaração de aplicação dos recursos">
                {head}
                <h2 className="mb-4 mt-2 text-center text-base font-bold text-gray-900">DECLARAÇÃO</h2>
                <EditableBlock
                  ai={false}
                  lines={8}
                  placeholder="Texto da declaração"
                  defaultText={`A ${orgName}${org?.cnpj ? `, inscrita no CNPJ ${formatDocument(org.cnpj)},` : ''} declara, sob as penas da lei, que os recursos recebidos por meio do instrumento${instrument ? ` ${instrument}` : ''}${project.process_number ? ` (Processo nº ${project.process_number})` : ''}, destinados ao projeto "${project.title}", no valor de ${money(approved)}, foram aplicados exclusivamente no cumprimento do objeto pactuado, conforme o plano de trabalho aprovado, e que os documentos originais das receitas e despesas permanecem arquivados na sede da entidade, à disposição dos órgãos de controle pelo prazo previsto no instrumento e na legislação aplicável.`}
                />
                <Signature org={orgName} />
              </Doc>
            );

          if (d === 'checklist' && stage && sigef) {
            return (
              <Doc key={d} projectId={project.id} title={`Checklist da prestação de contas ${stageTitle}`}>
                {head}
                <KV rows={[['Projeto', project.title], ['Instrumento', instrument]]} />
                <table className="w-full text-xs">
                  <thead><tr className="border-b border-gray-300 text-left text-gray-600"><th className="w-6 py-1">Nº</th><th>Documento</th><th className="pl-2">Situação</th></tr></thead>
                  <tbody>
                    {CHECKLIST[stage].map((it) => {
                      const a = sigef.answers.find((x) => x.stage === stage && x.item_no === it.no)?.answer;
                      return (
                        <tr key={it.no} className="break-inside-avoid border-b border-gray-100 align-top">
                          <td className="py-1">{it.no}</td>
                          <td className="py-1 pr-2">{it.label}</td>
                          <td className="whitespace-nowrap py-1 pl-2">{a ? ANSWER_LABEL[a] : '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </Doc>
            );
          }

          if (d === 'checklist') {
            const items = CHECKLISTS[template];
            const allPaid = invoices.length > 0 && invoices.every((i) => i.payment_status === 'pago');
            const unpaid = invoices.filter((i) => i.payment_status !== 'pago').length;
            const check = (it: (typeof items)[number]): { ok: boolean | null; text: string } => {
              if (it.auto === 'notas') return invoices.length ? { ok: true, text: `${invoices.length} nota(s) lançada(s)` } : { ok: false, text: 'Nenhuma nota lançada' };
              if (it.auto === 'pagos') return allPaid ? { ok: true, text: 'Todas as notas com pagamento registrado' } : { ok: false, text: invoices.length ? `${unpaid} nota(s) sem pagamento registrado` : 'Nenhuma nota lançada' };
              if (it.auto === 'extratos') return bankStatements.length ? { ok: true, text: `${bankStatements.length} extrato(s) anexado(s)` } : { ok: false, text: 'Nenhum extrato anexado' };
              if (it.auto === 'fotos') return photos.length ? { ok: true, text: `${photos.length} foto(s)` } : { ok: false, text: 'Nenhuma foto' };
              if (it.auto === 'fornecedores') return supplierDocs.length ? { ok: true, text: `${supplierDocs.length} documento(s)` } : { ok: false, text: 'Nenhum documento de fornecedor' };
              if (it.auto === 'metas') return goals.length ? { ok: true, text: `${goals.length} meta(s) cadastrada(s)` } : { ok: false, text: 'Nenhuma meta cadastrada' };
              if (it.doc) return has(it.doc) ? { ok: true, text: 'Neste conjunto' } : { ok: null, text: 'Não selecionado' };
              return { ok: null, text: 'Conferir' };
            };
            return (
              <Doc key={d} projectId={project.id} title="Lista de documentos a anexar">
                {head}
                <KV rows={[['Projeto', project.title], ['Instrumento', instrument], ['Modelo', TEMPLATES[template].label]]} />
                <table className="w-full text-xs">
                  <thead><tr className="border-b border-gray-300 text-left text-gray-600"><th className="w-6 py-1" /><th>Documento</th><th className="pl-2">No sistema</th></tr></thead>
                  <tbody>
                    {items.map((it) => {
                      const c = check(it);
                      const withDoc = it.auto && it.doc ? (has(it.doc) ? ' · gerado neste conjunto' : '') : '';
                      return (
                        <tr key={it.label} className="break-inside-avoid border-b border-gray-100 align-top">
                          <td className="py-1.5 text-base leading-none">{c.ok ? '☑' : '☐'}</td>
                          <td className="py-1.5 pr-2">{it.label}{it.note && <span className="block text-gray-500">{it.note}</span>}</td>
                          <td className="py-1.5 pl-2 text-gray-600">{c.text}{withDoc}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <p className="mt-3 text-xs text-gray-500">Esta lista é um ponto de partida. Cada termo, edital ou decreto pode pedir documentos a mais ou a menos: confira o texto do seu instrumento antes de protocolar.</p>
              </Doc>
            );
          }

          if (d === 'comprovante_despesas')
            return (
              <Doc key={d} projectId={project.id} title="Comprovante de despesas realizadas">
                {head}
                <p className="mb-3 text-sm text-gray-900">Declaro que os bens e serviços abaixo, pagos com recursos da parceria, foram recebidos e conferidos.</p>
                <KV rows={[['Projeto', project.title], ['Instrumento', instrument], ['Entidade', orgName], ['Período', from || to ? `${date(from ?? null)} a ${date(to ?? null)}` : period]]} />
                {invoices.length === 0 && <p className="text-sm text-gray-500">Nenhuma nota fiscal no período.</p>}
                {invoices.map((inv) => (
                  <div key={inv.id} className="mb-3 break-inside-avoid border-b border-gray-200 pb-2 text-sm text-gray-900">
                    <p className="font-medium">Nota fiscal nº {inv.invoice_number ?? 's/nº'} — emissão {date(inv.issue_date)}</p>
                    <p>Fornecedor: {inv.supplier_name}{inv.supplier_document ? ` — ${formatDocument(inv.supplier_document)}` : ''}</p>
                    {(inv.invoice_items ?? []).map((it) => (
                      <p key={it.id}>{itemName.get(it.budget_item_id)?.item_name ?? 'Item'} — {num(it.quantity)} {itemName.get(it.budget_item_id)?.unit ?? ''} × {money(it.unit_value)} = {money(it.total_value)}</p>
                    ))}
                    <p className="text-right font-medium">Total da nota: {money(Number(inv.value))}</p>
                  </div>
                ))}
                <p className="text-right text-sm font-bold text-gray-900">Total: {money(invoices.reduce((s, i) => s + Number(i.value), 0))}</p>
                <Signature org={orgName} />
              </Doc>
            );

          if (d === 'metas')
            return (
              <Doc key={d} projectId={project.id} title="Cumprimento das metas físicas">
                {head}
                <KV rows={[['Projeto', project.title], ['Instrumento', instrument]]} />
                <H>Metas do plano de trabalho</H>
                {goalsTable}
                <H>Itens do orçamento</H>
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-gray-300 text-left text-gray-600">
                      <th className="py-1">Item</th><th className="text-right">Qtd proposta</th><th className="text-right">Qtd adquirida</th>
                      <th className="text-right">Valor unit.</th><th className="text-right">Valor executado</th><th className="pl-2">Situação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {budgetItems.map((b) => {
                      const done = b.quantity_planned > 0 && b.quantity_executed >= b.quantity_planned;
                      const situ = done ? 'Cumprida' : b.quantity_executed > 0 ? 'Parcial' : 'Não iniciada';
                      return (
                        <tr key={b.id} className="border-b border-gray-100">
                          <td className="py-1">{b.item_name}<span className="block text-gray-400">{catLabels[b.category] ?? b.category}</span></td>
                          <td className="text-right">{num(b.quantity_planned)}</td>
                          <td className="text-right">{num(b.quantity_executed)}</td>
                          <td className="text-right">{money(b.unit_value_planned)}</td>
                          <td className="text-right">{money(b.total_value_executed)}</td>
                          <td className="pl-2">{situ}</td>
                        </tr>
                      );
                    })}
                    <tr className="font-bold">
                      <td className="pt-2">Total geral</td><td /><td />
                      <td className="text-right">{money(fin.planned)}</td>
                      <td className="text-right">{money(fin.executed)}</td>
                      <td className="pl-2">{executedPct}% executado</td>
                    </tr>
                  </tbody>
                </table>
                <H>Observações</H>
                <EditableBlock placeholder="Etapas operacionais (cotações, menor preço, instalação, registro fotográfico) e demais observações." lines={5} />
              </Doc>
            );

          if (d === 'bens' && assets.length > 0)
            return (
              <Doc key={d} projectId={project.id} title="Relação de bens permanentes e localização">
                {head}
                <KV rows={[['Projeto', project.title], ['Instrumento', instrument]]} />
                <table className="w-full text-xs">
                  <thead><tr className="border-b border-gray-300 text-left text-gray-600"><th className="py-1">Bem</th><th className="text-right">Qtd</th><th className="pl-3">Destinação</th><th className="pl-3">Local</th></tr></thead>
                  <tbody>
                    {assets.map((a) => (
                      <tr key={a.id} className="break-inside-avoid border-b border-gray-100 align-top">
                        <td className="py-1">{a.name}</td>
                        <td className="text-right">{num(Number(a.quantity))}{a.unit ? ` ${a.unit}` : ''}</td>
                        <td className="pl-3">{a.destination ?? '—'}{a.proof ? <span className="block text-gray-500">Comprovante: {a.proof}</span> : null}</td>
                        <td className="pl-3">{assetPlace(a) || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <Signature org={orgName} />
              </Doc>
            );

          if (d === 'bens')
            return (
              <Doc key={d} projectId={project.id} title="Relação de bens adquiridos">
                {head}
                <KV rows={[['Projeto', project.title], ['Instrumento', instrument]]} />
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-gray-300 text-left text-gray-600">
                      <th className="py-1">Bem</th><th>Un.</th><th className="text-right">Qtd</th><th className="text-right">Valor total</th><th className="pl-3">Destinação / local</th>
                    </tr>
                  </thead>
                  <tbody>
                    {budgetItems.filter((b) => b.quantity_executed > 0).map((b) => (
                      <tr key={b.id} className="border-b border-gray-100">
                        <td className="py-1">{b.item_name}</td>
                        <td>{b.unit ?? '—'}</td>
                        <td className="text-right">{num(b.quantity_executed)}</td>
                        <td className="text-right">{money(b.total_value_executed)}</td>
                        <td className="pl-3"><EditableCell id={b.id} placeholder="Ex.: sala de atividades" /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <EditableBlock placeholder="Destinação dos bens (ex.: incorporados ao patrimônio da entidade / doados ao beneficiário) e local de guarda." lines={3} />
                <Signature org={orgName} />
              </Doc>
            );

          if (d === 'final')
            return (
              <Doc key={d} projectId={project.id} title="Relatório final de execução do objeto">
                {head}
                <H>1. Identificação</H>
                {identificacao}
                <H>2. Atividades realizadas</H>
                <EditableBlock placeholder="Descreva as atividades realizadas durante toda a vigência." lines={8} />
                <H>3. Considerações finais</H>
                <EditableBlock placeholder="Declare o cumprimento do objeto e faça as considerações finais." lines={5} />
                <Signature org={orgName} />
              </Doc>
            );

          if (d === 'resultados')
            return (
              <Doc key={d} projectId={project.id} title="Relatório de resultados da execução do projeto">
                {head}
                <H>1. Identificação</H>
                {identificacao}
                <H>2. Benefícios e impactos para o público atendido</H>
                <EditableBlock placeholder="Quem foi beneficiado e quais mudanças o projeto trouxe." lines={5} />
                <H>3. Execução do objeto</H>
                <p className="mb-2 text-sm text-gray-900">Execução física/financeira registrada no sistema: <strong>{executedPct}%</strong> do valor previsto ({money(fin.executed)} de {money(fin.planned)}).</p>
                <EditableBlock placeholder="Resultado esperado × resultado alcançado." lines={4} />
                <H>4. Dificuldades encontradas e alternativas adotadas</H>
                <EditableBlock placeholder="Dificuldades e como foram superadas." lines={4} />
                <H>5. Possibilidade de sustentabilidade</H>
                <EditableBlock placeholder="Como os resultados terão continuidade após o fim do recurso." lines={4} />
                <Signature org={orgName} />
              </Doc>
            );

          if (d === 'impacto')
            return (
              <Doc key={d} projectId={project.id} title="Relatório de impacto">
                {head}
                <KV
                  rows={[
                    ['Projeto', project.title],
                    ['Apoiador', project.granting_partner ?? fs?.name],
                    ['Período', period],
                    ['Valor apoiado', money(approved)],
                    ['Objeto', project.object],
                  ]}
                />
                <H>O que foi realizado</H>
                <EditableBlock placeholder="Resumo das ações financiadas com o apoio." lines={6} />
                <H>Pessoas beneficiadas e resultados</H>
                <EditableBlock placeholder="Número de beneficiados, resultados e depoimentos." lines={6} />
                <H>Uso dos recursos</H>
                <p className="mb-2 text-sm text-gray-900">
                  Do valor de {money(approved)}, foram aplicados {money(spent)} ({percentOf(spent, approved)}%). O detalhamento está no relatório financeiro.
                </p>
                <H>Agradecimento</H>
                <EditableBlock placeholder="Mensagem de agradecimento ao apoiador." lines={3} />
                <Signature org={orgName} />
              </Doc>
            );

          if (d === 'fotografico')
            return (
              <Doc key={d} projectId={project.id} title="Relatório fotográfico">
                {head}
                <KV rows={[['Projeto', project.title], ['Instrumento', instrument], ['Entidade', orgName]]} />
                {photos.length === 0 && <p className="text-sm text-gray-500">Nenhuma foto cadastrada no projeto.</p>}
                <div className="grid grid-cols-2 gap-3">
                  {photos.map((p) => {
                    const url = photoUrls.get(p.file_path);
                    return (
                      <figure key={p.id} className="break-inside-avoid text-xs text-gray-700">
                        {url ? (
                          <PhotoFrame
                            photoId={p.id}
                            url={url}
                            alt={p.caption ?? 'Foto do projeto'}
                            x0={Number(p.frame_x ?? 50)}
                            y0={Number(p.frame_y ?? 50)}
                            zoom0={Number(p.frame_zoom ?? 1)}
                            dateLabel={!p.stamped && p.taken_at ? date(p.taken_at) : null}
                          />
                        ) : (
                          <div className="flex aspect-[4/3] items-center justify-center rounded border border-gray-200 text-gray-400">Imagem indisponível</div>
                        )}
                        <figcaption className="mt-1">
                          {p.caption ?? ''}
                          {p.budget_item_ids.length > 0 && (
                            <span className="block text-gray-400">
                              {p.budget_item_ids.map((i) => itemName.get(i)?.item_name).filter(Boolean).join(', ')}
                            </span>
                          )}
                        </figcaption>
                      </figure>
                    );
                  })}
                </div>
              </Doc>
            );

          // oficio
          return (
            <Doc key={d} projectId={project.id} title={template === 'empresa' || template === 'doacao' ? 'Carta de encaminhamento' : 'Ofício de encaminhamento da prestação de contas'}>
              {head}
              <p className="mb-4 text-right text-sm text-gray-900">Local e data: ______________________, ____ de ______________ de ______</p>
              <p className="mb-1 text-sm text-gray-900">À</p>
              <EditableBlock
                placeholder="Destinatário (nome do órgão, cargo, endereço)"
                lines={2}
                ai={false}
                defaultText={project.granting_partner || TEMPLATES[template].recipient}
              />
              <p className="mb-4 text-sm text-gray-900">
                <strong>Assunto:</strong> Encaminhamento da prestação de contas{instrument ? ` — ${instrument}` : ''}
                {project.process_number ? ` — Processo nº ${project.process_number}` : ''}.
              </p>
              <EditableBlock
                placeholder={`Prezados(as), a ${orgName} encaminha a prestação de contas ${stageTitle ? `${stageTitle} ` : ''}do projeto "${project.title}", referente ao período de ${period}, composta pelos documentos anexos. Solicitamos a análise e, estando regular, a baixa/aprovação da prestação de contas.`}
                lines={8}
              />
              <p className="mt-4 text-sm text-gray-900">Atenciosamente,</p>
              <Signature org={orgName} />
            </Doc>
          );
        })}

        <p className="mx-auto max-w-4xl text-center text-[10px] text-gray-400 print:hidden">
          Gerado pelo {PRODUCT_NAME}. Valores calculados a partir dos lançamentos do projeto — revise antes de protocolar.
        </p>
      </div>
    </div>
  );
}
