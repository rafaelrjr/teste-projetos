import { visibleSections, type PublicSection } from '@/lib/public-page/sections';
import { ScrollTop } from '@/components/ui/scroll-top';
import { createAdminClient } from '@/lib/supabase/admin';
import { getPublicLogoUrl } from '@/lib/utils/logo';
import { vocabLabels, type VocabItem } from '@/lib/vocabulary';
import { notFound } from 'next/navigation';
import { ShieldCheck, FileText, Image as ImageIcon, Landmark, Receipt } from 'lucide-react';

// ATENÇÃO — esta página é PÚBLICA de propósito (ver middleware.ts): é a
// tela que abre quando alguém (ex: um auditor) escaneia o QR Code de uma
// etiqueta física. Por isso:
//   1. Usa o cliente admin (service role) para ler os dados, já que um
//      visitante anônimo não tem sessão para passar pelas regras de RLS.
//   2. TODA busca é filtrada por projectId — nunca há como, a partir
//      desta página, ver outro projeto ou a lista de projetos.
//   3. É 100% somente leitura: nenhum formulário, nenhum botão de editar,
//      excluir ou anexar. Só visualização e download de arquivos já
//      existentes (via link assinado temporário, gerado na hora).
//
// Por decisão explícita da instituição, esta página mostra dados
// financeiros (valores de itens, notas fiscais) para fins de
// transparência com órgãos financiadores/auditores — não é um vazamento
// acidental. Se no futuro isso não for mais desejado, é só remover as
// seções correspondentes aqui.

const BUCKET = 'project-documents';

const ACCOUNT_TYPE_LABEL: Record<string, string> = {
  corrente: 'Conta corrente',
  investimento: 'Conta investimento',
};


function formatCurrency(value: number) {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatDate(dateStr: string | null) {
  if (!dateStr) return '—';
  return new Date(dateStr + 'T00:00:00').toLocaleDateString('pt-BR');
}

export default async function VerificarProjetoPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    notFound();
  }

  const [
    { data: project },
    { data: budgetItems },
    { data: invoices },
    { data: documents },
    { data: photos },
    { data: bankStatements },
    { data: requirements },
  ] = await Promise.all([
    admin
      .from('projects')
      .select(
        'organization_id, public_verification_enabled, public_verification_files, code, title, object, granting_partner, edital_number, parliamentary_amendment_number, term_type, term_number, tr_number, signature_date, start_date, end_date, approved_value, counterpart_value, year, funding_sources(name), project_statuses(name)'
      )
      .eq('id', projectId)
      .single(),
    admin
      .from('budget_items')
      .select('id, item_name, category, unit, quantity_planned, unit_value_planned, quantity_executed, total_value_executed')
      .eq('project_id', projectId),
    admin
      .from('invoices')
      .select('id, supplier_name, supplier_document, invoice_number, issue_date, value, file_path, payment_status, payment_date, payment_proof_path')
      .eq('project_id', projectId),
    admin
      .from('project_documents')
      .select('id, doc_type, file_name, file_path, uploaded_at')
      .eq('project_id', projectId),
    admin
      .from('project_photos')
      .select('id, file_path, caption, context, budget_item_ids')
      .eq('project_id', projectId),
    admin
      .from('bank_statements')
      .select('id, account_type, bank_name, period_start, period_end, file_path')
      .eq('project_id', projectId),
    admin.from('project_requirements').select('id, description, category, status, source_reference').eq('project_id', projectId),
  ]);

  // Só abre se a instituição ligou a página para este projeto (e a conta está ativa).
  if (!project || !project.public_verification_enabled) notFound();
  const { data: orgRow } = await admin.from('organizations').select('active').eq('id', project.organization_id).maybeSingle();
  if (!orgRow?.active) notFound();
  const showFiles = Boolean(project.public_verification_files);
  // Consulta separada: se o SQL novo ainda não rodou, a página continua abrindo com tudo.
  const { data: content } = await admin.from('projects').select('public_sections, public_message').eq('id', projectId).maybeSingle();
  const sections = visibleSections(content?.public_sections);
  const show = (s: PublicSection) => sections.includes(s);
  const publicMessage = (content?.public_message as string | null) ?? null;

  // Marca e listas de opções da organização DONA deste projeto (esta página é
  // pública e usa a chave de serviço, então a organização é sempre derivada do
  // projeto — nunca de quem acessa).
  const [{ data: org }, { data: vocabRows }] = await Promise.all([
    admin.from('organization_settings').select('company_name, logo_path').eq('organization_id', project.organization_id).maybeSingle(),
    admin.from('vocabulary_items').select('id, kind, key, label, sort_order, active').eq('organization_id', project.organization_id),
  ]);
  const vocab = (vocabRows ?? []) as VocabItem[];
  const CATEGORY_LABEL = vocabLabels(vocab, 'budget_category');
  const DOC_TYPE_LABEL = vocabLabels(vocab, 'document_type');
  const TERM_TYPE_LABEL = vocabLabels(vocab, 'term_type');

  // Itens de cada NF — busca separada porque depende dos IDs das notas
  // fiscais já encontradas acima.
  const invoiceIds = (invoices ?? []).map((i) => i.id);
  const { data: invoiceItems } =
    invoiceIds.length > 0
      ? await admin.from('invoice_items').select('id, invoice_id, budget_item_id, quantity, unit_value, total_value').in('invoice_id', invoiceIds)
      : { data: [] as { id: string; invoice_id: string; budget_item_id: string; quantity: number; unit_value: number; total_value: number }[] };

  // Gera links de download temporários (assinados) para todos os arquivos
  // desta página de uma vez só — nunca expomos o bucket privado direto.
  // Notas, comprovantes e extratos só têm link se a instituição permitiu.
  // E só assina caminhos que pertencem a ESTE projeto (prefixo "<id>/").
  const allPaths = [
    ...(show('documentos') ? (documents ?? []).map((d) => d.file_path) : []),
    ...(show('fotos') ? (photos ?? []).map((p) => p.file_path) : []),
    ...(showFiles && show('extratos') ? (bankStatements ?? []).map((s) => s.file_path).filter((p): p is string => Boolean(p)) : []),
    ...(showFiles && show('notas') ? (invoices ?? []).flatMap((i) => [i.file_path, i.payment_proof_path].filter(Boolean) as string[]) : []),
  ].filter((p) => p.startsWith(`${projectId}/`));
  const urlMap = new Map<string, string>();
  if (allPaths.length > 0) {
    const { data: signedUrls } = await admin.storage.from(BUCKET).createSignedUrls(allPaths, 60 * 10);
    signedUrls?.forEach((s) => {
      if (s.signedUrl && s.path) urlMap.set(s.path, s.signedUrl);
    });
  }

  const logoUrl = getPublicLogoUrl(org?.logo_path ?? null);
  const companyName = org?.company_name ?? 'Instituição';
  const fundingSourceName = (project.funding_sources as unknown as { name: string } | null)?.name;
  const statusName = (project.project_statuses as unknown as { name: string } | null)?.name;
  const termLine = [project.term_type ? TERM_TYPE_LABEL[project.term_type] : null, project.term_number ? `nº ${project.term_number}` : null]
    .filter(Boolean)
    .join(' ');

  const totalPlanned = (budgetItems ?? []).reduce((sum, i) => sum + i.quantity_planned * i.unit_value_planned, 0);
  const totalExecuted = (budgetItems ?? []).reduce((sum, i) => sum + i.total_value_executed, 0);

  function itemsForInvoice(invoiceId: string) {
    return (invoiceItems ?? []).filter((ii) => ii.invoice_id === invoiceId);
  }

  function itemName(budgetItemId: string) {
    return (budgetItems ?? []).find((b) => b.id === budgetItemId)?.item_name ?? 'Item removido';
  }

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-8">
      <ScrollTop />
      <div className="mx-auto max-w-3xl">
        {/* Cabeçalho institucional */}
        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-gray-200 bg-white p-4">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt={companyName} className="h-12 w-12 object-contain" />
          ) : (
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand text-sm font-bold text-white">
              {companyName.slice(0, 3).toUpperCase()}
            </div>
          )}
          <div>
            <p className="text-sm font-semibold text-gray-900">{companyName}</p>
            <p className="flex items-center gap-1 text-xs text-status-ok">
              <ShieldCheck size={13} />
              Página pública de conferência — somente leitura
            </p>
          </div>
        </div>

        {/* Dados do projeto */}
        <div className="mb-6 rounded-2xl border border-gray-200 bg-white p-5">
          <h1 className="text-lg font-bold text-gray-900">
            {project.code} — {project.title}
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            {fundingSourceName ?? 'Sem fonte de recurso'}
            {project.granting_partner ? ` · ${project.granting_partner}` : ''}
            {statusName ? ` · ${statusName}` : ''}
          </p>

          {project.object && (
            <div className="mt-3 text-sm">
              <p className="text-xs uppercase tracking-wide text-gray-400">Objeto</p>
              <p className="mt-0.5 text-gray-700">{project.object}</p>
            </div>
          )}

          <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div><p className="text-xs text-gray-400">Vigência</p><p className="text-gray-700">{formatDate(project.start_date)} a {formatDate(project.end_date)}</p></div>
            <div><p className="text-xs text-gray-400">Valor aprovado</p><p className="font-semibold text-gray-700">{formatCurrency(project.approved_value)}</p></div>
            <div><p className="text-xs text-gray-400">Orçado (itens)</p><p className="font-semibold text-gray-700">{formatCurrency(totalPlanned)}</p></div>
            <div><p className="text-xs text-gray-400">Executado</p><p className="font-semibold text-gray-700">{formatCurrency(totalExecuted)}</p></div>
          </div>

          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-400">
            {project.edital_number && <span>Edital: {project.edital_number}</span>}
            {project.parliamentary_amendment_number && <span>Emenda: {project.parliamentary_amendment_number}</span>}
            {termLine && <span>{termLine}</span>}
            {project.tr_number && <span>TR: {project.tr_number}</span>}
          </div>
        </div>

        {publicMessage && (
          <p className="mb-6 whitespace-pre-line rounded-2xl border border-gray-200 bg-white p-5 text-sm text-gray-700">{publicMessage}</p>
        )}

        {/* Itens do orçamento */}
        {show('orcamento') && (
        <Section title="Itens do orçamento">
          <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
            <table className="table-cards w-full min-w-[600px] text-sm">
              <thead className="border-b border-gray-200 bg-gray-50 text-left text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-4 py-2">Item</th>
                  <th className="px-4 py-2">Categoria</th>
                  <th className="px-4 py-2 text-right">Qtd. prevista</th>
                  <th className="px-4 py-2 text-right">Valor previsto</th>
                  <th className="px-4 py-2 text-right">Qtd. executada</th>
                  <th className="px-4 py-2 text-right">Valor executado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(budgetItems ?? []).map((item) => (
                  <tr key={item.id} id={`item-${item.id}`} className="scroll-mt-6">
                    <td data-primary className="px-4 py-2 text-gray-700">{item.item_name}</td>
                    <td data-label="Categoria" className="px-4 py-2 text-gray-500">{CATEGORY_LABEL[item.category] ?? item.category}</td>
                    <td data-label="Qtd. prevista" className="px-4 py-2 text-right text-gray-700">{item.quantity_planned}</td>
                    <td data-label="Valor previsto" className="px-4 py-2 text-right text-gray-700">{formatCurrency(item.quantity_planned * item.unit_value_planned)}</td>
                    <td data-label="Qtd. executada" className="px-4 py-2 text-right text-gray-700">{item.quantity_executed}</td>
                    <td data-label="Valor executado" className="px-4 py-2 text-right text-gray-700">{formatCurrency(item.total_value_executed)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {(budgetItems ?? []).length === 0 && <p className="p-4 text-center text-sm text-gray-400">Nenhum item cadastrado.</p>}
          </div>
        </Section>
        )}

        {/* Notas fiscais */}
        {show('notas') && (
        <Section title="Notas fiscais e pagamentos">
          <div className="space-y-2">
            {(invoices ?? []).map((inv) => (
              <div key={inv.id} className="rounded-2xl border border-gray-200 bg-white p-3 text-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-gray-700">
                      {inv.supplier_name}
                      {inv.invoice_number ? ` — NF ${inv.invoice_number}` : ''}
                    </p>
                    <p className="text-xs text-gray-400">
                      {formatCurrency(inv.value)} · Emitida em {formatDate(inv.issue_date)}
                    </p>
                  </div>
                  <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${inv.payment_status === 'pago' ? 'bg-status-ok/10 text-status-ok' : 'bg-status-danger/10 text-status-danger'}`}>
                    {inv.payment_status === 'pago' ? `Pago em ${formatDate(inv.payment_date)}` : 'Pendente'}
                  </span>
                </div>

                {itemsForInvoice(inv.id).length > 0 && (
                  <div className="mt-2 space-y-1 border-t border-gray-100 pt-2">
                    {itemsForInvoice(inv.id).map((ii) => (
                      <p key={ii.id} className="text-xs text-gray-500">
                        {itemName(ii.budget_item_id)} — {ii.quantity} x {formatCurrency(ii.unit_value)} = {formatCurrency(ii.total_value)}
                      </p>
                    ))}
                  </div>
                )}

                <div className="mt-2 flex gap-3 text-xs">
                  {inv.file_path && urlMap.has(inv.file_path) && (
                    <a href={urlMap.get(inv.file_path)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-brand hover:underline">
                      <FileText size={12} /> Ver NF
                    </a>
                  )}
                  {inv.payment_proof_path && urlMap.has(inv.payment_proof_path) && (
                    <a href={urlMap.get(inv.payment_proof_path)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-status-ok hover:underline">
                      <Receipt size={12} /> Ver comprovante
                    </a>
                  )}
                </div>
              </div>
            ))}
            {(invoices ?? []).length === 0 && <p className="text-sm text-gray-400">Nenhuma nota fiscal cadastrada.</p>}
          </div>
        </Section>
        )}

        {/* Extratos bancários */}
        {show('extratos') && (
        <Section title="Extratos bancários">
          <div className="space-y-3">
            {(['corrente', 'investimento'] as const).map((type) => {
              // Só mostra registros com extrato de fato anexado — "conta
              // cadastrada mas sem extrato ainda" não tem o que conferir.
              const typeStatements = (bankStatements ?? []).filter((s) => s.account_type === type && s.file_path);
              return (
                <div key={type} className="rounded-2xl border border-gray-200 bg-white p-3 text-sm">
                  <p className="flex items-center gap-1.5 text-gray-700">
                    <Landmark size={14} className="text-gray-400" />
                    {ACCOUNT_TYPE_LABEL[type]}
                  </p>
                  <div className="mt-2 space-y-1">
                    {typeStatements.map((s) => (
                      <div key={s.id} className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-1.5 text-xs">
                        <span className="text-gray-600">
                          {formatDate(s.period_start)} — {formatDate(s.period_end)}
                          {s.bank_name && ` · ${s.bank_name}`}
                        </span>
                        {urlMap.has(s.file_path!) && (
                          <a href={urlMap.get(s.file_path!)} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">
                            Ver extrato
                          </a>
                        )}
                      </div>
                    ))}
                    {typeStatements.length === 0 && <p className="text-xs text-gray-400">Nenhum extrato anexado.</p>}
                  </div>
                </div>
              );
            })}
          </div>
        </Section>
        )}

        {/* Fotos de comprovação */}
        {show('fotos') && (
        <Section title="Fotos de comprovação">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {(photos ?? []).map((photo) => {
              const url = urlMap.get(photo.file_path);
              return (
                <a
                  key={photo.id}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="overflow-hidden rounded-lg border border-gray-200 bg-white"
                >
                  {url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={url} alt={photo.caption ?? 'Foto'} loading="lazy" decoding="async" className="h-24 w-full object-cover" />
                  ) : (
                    <div className="flex h-24 w-full items-center justify-center bg-gray-100 text-gray-400">
                      <ImageIcon size={20} />
                    </div>
                  )}
                </a>
              );
            })}
          </div>
          {(photos ?? []).length === 0 && <p className="text-sm text-gray-400">Nenhuma foto anexada.</p>}
        </Section>
        )}

        {/* Documentos-base */}
        {show('documentos') && (
        <Section title="Documentos-base">
          <div className="space-y-2">
            {(documents ?? []).map((doc) => (
              <div key={doc.id} className="flex items-center justify-between rounded-2xl border border-gray-200 bg-white p-3 text-sm">
                <span className="flex items-center gap-2 text-gray-700">
                  <FileText size={14} className="text-gray-400" />
                  {doc.file_name}
                </span>
                <div className="flex items-center gap-3">
                  <span className="text-xs uppercase text-gray-400">{DOC_TYPE_LABEL[doc.doc_type] ?? doc.doc_type}</span>
                  {urlMap.has(doc.file_path) && (
                    <a href={urlMap.get(doc.file_path)} target="_blank" rel="noopener noreferrer" className="text-xs text-brand hover:underline">
                      Baixar
                    </a>
                  )}
                </div>
              </div>
            ))}
            {(documents ?? []).length === 0 && <p className="text-sm text-gray-400">Nenhum documento anexado.</p>}
          </div>
        </Section>
        )}

        {/* Requisitos e conformidade */}
        {show('requisitos') && (requirements ?? []).length > 0 && (
          <Section title="Regras e requisitos do projeto">
            <div className="space-y-2">
              {(requirements ?? []).map((req) => (
                <div key={req.id} className="flex items-start justify-between gap-3 rounded-2xl border border-gray-200 bg-white p-3 text-sm">
                  <div>
                    <p className="text-gray-800">{req.description}</p>
                    {req.source_reference && <p className="mt-0.5 text-xs text-gray-400">Fonte: {req.source_reference}</p>}
                  </div>
                  <span className="whitespace-nowrap text-xs font-medium">
                    {req.status === 'atendido' ? 'Atendido' : req.status === 'nao_aplicavel' ? 'N/A' : 'Pendente'}
                  </span>
                </div>
              ))}
            </div>
          </Section>
        )}

        <p className="mt-6 text-center text-xs text-gray-400">
          Página pública de conferência, gerada automaticamente. Restrita a este projeto — não dá
          acesso a nenhum outro projeto ou área do sistema.
        </p>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-6">
      <h2 className="mb-2 text-sm font-bold text-gray-900">{title}</h2>
      {children}
    </section>
  );
}
