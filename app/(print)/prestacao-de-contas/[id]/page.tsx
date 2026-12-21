import { notFound } from 'next/navigation';
import { getProjectById } from '@/lib/actions/projetos';
import { getOrganizationSettings } from '@/lib/actions/configuracoes';
import { getVocabulary } from '@/lib/actions/vocabulario';
import { vocabLabels, customFieldRows } from '@/lib/vocabulary';
import { getPublicLogoUrl } from '@/lib/utils/logo';
import { signReportPaths, fileKind } from '@/lib/utils/report-files';
import { summarizeFinance, percentOf } from '@/lib/utils/financeiro';
import { TEMPLATES, isTemplateKey, resolveTemplate, type DocKey } from '@/lib/utils/report-templates';
import { PRODUCT_NAME } from '@/lib/product';
import { getEntitlements } from '@/lib/billing/entitlements';
import { hasFeature } from '@/lib/billing/features';
import { UpgradeNotice } from '@/components/billing/upgrade-notice';
import { PrestacaoToolbar } from '@/components/prestacao/prestacao-toolbar';
import { EditableBlock, EditableCell, AiScope } from '@/components/prestacao/editable-block';
import { PhotoFrame } from '@/components/prestacao/photo-frame';
import type { BudgetItem, Invoice, InvoiceItem, ProjectPhoto } from '@/lib/types/projeto';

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
  searchParams: Promise<{ modelo?: string; docs?: string }>;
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
  const docs: DocKey[] = tplDocs.filter((d) => (asked.length ? asked.includes(d) : true));
  const has = (d: DocKey) => docs.includes(d);

  const org = await getOrganizationSettings().catch(() => null);
  const vocab = await getVocabulary();
  const termLabels = vocabLabels(vocab, 'term_type');
  const catLabels = vocabLabels(vocab, 'budget_category');
  const orgName = org?.company_name ?? 'Instituição';
  const logoUrl = getPublicLogoUrl(org?.logo_path ?? null);

  const budgetItems = ((project.budget_items ?? []) as BudgetItem[]).slice().sort((a, b) => a.item_name.localeCompare(b.item_name));
  const invoices = ((project.invoices ?? []) as (Invoice & { invoice_items?: InvoiceItem[] })[])
    .slice()
    .sort((a, b) => (a.issue_date ?? '').localeCompare(b.issue_date ?? ''));
  const photos = ((project.project_photos ?? []) as ProjectPhoto[]).slice().sort((a, b) => a.uploaded_at.localeCompare(b.uploaded_at));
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
        ['CNPJ', org?.cnpj],
        ['Endereço', org?.address],
        ['Período de execução', period],
        ['Objeto', project.object],
        ...customFieldRows(vocab, (project as { custom_values?: Record<string, string> | null }).custom_values),
      ]}
    />
  );

  const resumoFinanceiro = (
    <>
      <H>Resumo financeiro</H>
      <table className="w-full text-sm">
        <tbody>
          {[
            ['Entrada de recurso (valor aprovado)', money(approved)],
            ['Contrapartida', money(counterpart)],
            ['Total de entradas', money(approved + counterpart)],
            ['Saídas (notas fiscais lançadas)', money(spent)],
            ['Saldo (entradas − saídas, sem rendimentos)', money(approved + counterpart - spent)],
          ].map(([k, v]) => (
            <tr key={k} className="border-b border-gray-100">
              <td className="py-1 text-gray-700">{k}</td>
              <td className="py-1 text-right font-medium text-gray-900">{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-gray-500">Rendimentos de aplicação, tarifas bancárias e devoluções, se houver, informe abaixo:</p>
      <EditableBlock placeholder="Ex.: Rendimentos R$ ...; Tarifa TED/DOC R$ ...; Devolução de recurso R$ ..." lines={2} />
    </>
  );

  return (
    <div>
      <PrestacaoToolbar projectId={project.id} template={template} selected={docs} />
      <style>{`@page{size:A4;margin:0}.editable-block:empty:before{content:attr(data-placeholder);color:#9ca3af}@media print{.editable-block:empty{display:none}.editable-block:empty:before{content:''}}`}</style>

      <div className="px-4 py-6 print:p-0">
        <p className="mx-auto mb-4 max-w-4xl text-xs text-gray-500 print:hidden">
          Modelo: <strong>{TEMPLATES[template].label}</strong> — {TEMPLATES[template].description}
        </p>

        {docs.length === 0 && <p className="text-center text-sm text-gray-500">Selecione ao menos um documento.</p>}

        {docs.map((d) => {
          const head = (
            <div className="mb-4 flex items-center gap-3 text-sm text-gray-700">
              {logoUrl && /* eslint-disable-next-line @next/next/no-img-element */ <img src={logoUrl} alt="" className="h-12 w-auto" />}
              <div>
                <p className="font-bold text-gray-900">{orgName}</p>
                {org?.cnpj && <p className="text-xs">CNPJ: {org.cnpj}</p>}
              </div>
            </div>
          );

          if (d === 'execucao_objeto')
            return (
              <Doc key={d} projectId={project.id} title="Relatório de execução do objeto">
                {head}
                <H>1. Identificação</H>
                {identificacao}
                <H>2. Ações realizadas</H>
                <EditableBlock placeholder="Descreva as ações realizadas no período, relacionando-as às metas do plano de trabalho." lines={10} />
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
                      {inv.supplier_document ? ` (${inv.supplier_document})` : ''}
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

          if (d === 'metas')
            return (
              <Doc key={d} projectId={project.id} title="Cumprimento das metas físicas">
                {head}
                <KV rows={[['Projeto', project.title], ['Instrumento', instrument]]} />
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
                    const day = p.taken_at ?? p.uploaded_at.slice(0, 10);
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
                            dateLabel={p.stamped ? null : date(day)}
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
                placeholder={`Prezados(as), a ${orgName} encaminha a prestação de contas do projeto "${project.title}", referente ao período de ${period}, composta pelos documentos anexos. Solicitamos a análise e, estando regular, a baixa/aprovação da prestação de contas.`}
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
