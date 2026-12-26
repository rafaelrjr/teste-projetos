import { notFound } from 'next/navigation';
import { formatDocument, formatPhone } from '@/lib/utils/masks';
import { getProjectById } from '@/lib/actions/projetos';
import { getOrganizationSettings } from '@/lib/actions/configuracoes';
import { getVocabulary } from '@/lib/actions/vocabulario';
import { vocabLabels } from '@/lib/vocabulary';
import { getPublicLogoUrl } from '@/lib/utils/logo';
import { MONTHS } from '@/lib/utils/metas';
import { resolveCover } from '@/lib/utils/capa';
import { getEntitlements } from '@/lib/billing/entitlements';
import { hasFeature } from '@/lib/billing/features';
import { UpgradeNotice } from '@/components/billing/upgrade-notice';
import { PrintBar } from '@/components/projetos/print-bar';
import type { BudgetItem, ProjectDisbursement, ProjectGoal } from '@/lib/types/projeto';

// Projeto para apresentação: reúne o plano de trabalho cadastrado, sem dados de execução,
// para imprimir ou salvar em PDF e usar na captação de recursos.

const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (v: number) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
const date = (d: string | null | undefined) => (d ? new Date(d + 'T00:00:00').toLocaleDateString('pt-BR') : '');

function Block({ title, text }: { title: string; text: string | null | undefined }) {
  if (!text || !text.trim()) return null;
  return (
    <section className="mb-6 break-inside-avoid">
      <h2 className="mb-1.5 text-sm font-bold text-gray-900">{title}</h2>
      <p className="whitespace-pre-line text-sm leading-relaxed text-gray-800">{text.trim()}</p>
    </section>
  );
}

export default async function PropostaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!hasFeature(await getEntitlements(), 'print_project')) return <UpgradeNotice feature="Impressão do projeto" backHref={`/projetos/${id}`} />;
  const project = await getProjectById(id).catch(() => null);
  if (!project) notFound();

  const org = await getOrganizationSettings().catch(() => null);
  const vocab = await getVocabulary();
  const catLabels = vocabLabels(vocab, 'budget_category');
  const logoUrl = getPublicLogoUrl(org?.logo_path ?? null);
  const rawColor = (org as { brand_color?: string | null } | null)?.brand_color ?? '';
  const brand = /^#[0-9a-fA-F]{6}$/.test(rawColor) ? rawColor : '#1f3a5f';
  // Texto escuro em fundos claros e branco em fundos escuros (luminância relativa, WCAG).
  const lin = (c: number) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : Math.pow((c / 255 + 0.055) / 1.055, 2.4));
  const lum = 0.2126 * lin(parseInt(brand.slice(1, 3), 16)) + 0.7152 * lin(parseInt(brand.slice(3, 5), 16)) + 0.0722 * lin(parseInt(brand.slice(5, 7), 16));
  const onBrand = lum > 0.4 ? '#12123A' : '#FFFFFF';

  const p = project as unknown as Record<string, string | number | null | undefined>;
  const text = (k: string) => (p[k] == null ? null : String(p[k]));
  const goals = ((project.project_goals ?? []) as ProjectGoal[]).slice().sort((a, b) => a.number - b.number);
  const disb = ((project.project_disbursements ?? []) as ProjectDisbursement[]).slice().sort((a, b) => a.year * 12 + a.month - (b.year * 12 + b.month));
  const items = (project.budget_items ?? []) as BudgetItem[];
  const funding = (project.funding_sources as { name: string } | null)?.name;
  const cover = new Set(resolveCover((project as unknown as { cover_fields?: unknown }).cover_fields));
  const termLabels = vocabLabels(vocab, 'term_type');
  const coverLine = [
    cover.has('funding') ? funding : null,
    cover.has('instrument') && project.term_type ? termLabels[project.term_type] ?? project.term_type : null,
    cover.has('granting') ? project.granting_partner : null,
    cover.has('parliamentarian') && project.parliamentarian_name ? `Parlamentar: ${project.parliamentarian_name}` : null,
    cover.has('amendment') && project.parliamentary_amendment_number ? `Emenda nº ${project.parliamentary_amendment_number}` : null,
    cover.has('edital') && project.edital_number ? `Edital nº ${project.edital_number}` : null,
    cover.has('term') && project.term_number ? `Termo nº ${project.term_number}` : null,
    cover.has('process') && project.process_number ? `Processo nº ${project.process_number}` : null,
    cover.has('tr') && project.tr_number ? `TR nº ${project.tr_number}` : null,
    cover.has('signature') && project.signature_date ? `Assinado em ${date(project.signature_date)}` : null,
  ].filter(Boolean) as string[];
  const showPeriod = cover.has('period') && !!(project.start_date || project.end_date);
  const showContact = cover.has('contact') && !!(org?.address || org?.phone || org?.email);

  const byCategory = new Map<string, BudgetItem[]>();
  for (const it of items) {
    const k = catLabels[it.category] ?? it.category;
    byCategory.set(k, [...(byCategory.get(k) ?? []), it]);
  }
  const totalItems = items.reduce((t, i) => t + Number(i.quantity_planned) * Number(i.unit_value_planned), 0);
  const approved = Number(project.approved_value);
  const counterpart = Number(project.counterpart_value ?? 0);
  const audience = [text('target_audience'), p.beneficiaries_planned ? `Beneficiários previstos: ${num(Number(p.beneficiaries_planned))}` : ''].filter(Boolean).join('\n');

  return (
    <>
      <PrintBar backHref={`/projetos/${project.id}#plano`} hint="O documento sai com o que está cadastrado no Plano de trabalho e no Orçamento. Na janela de impressão, desmarque 'Cabeçalhos e rodapés' se aparecer." />
      <style>{'@page { size: A4; margin: 0; }'}</style>
      <div className="mx-auto max-w-3xl bg-white p-8 print:p-0 print:px-[16mm]">
        <table className="w-full border-collapse">
          <thead className="hidden print:table-header-group"><tr><td className="h-[16mm] p-0" /></tr></thead>
          <tfoot className="hidden print:table-footer-group"><tr><td className="h-[16mm] p-0" /></tr></tfoot>
          <tbody><tr><td className="p-0 align-top">
            <header
              className="mb-10 flex min-h-[250mm] break-after-page flex-col justify-between rounded-sm p-10 print:min-h-[262mm] print:rounded-none"
              style={{ backgroundColor: brand, color: onBrand, WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}
            >
              <div className="flex items-center gap-4">
                {logoUrl && (
                  <span className="flex h-20 w-20 items-center justify-center rounded-lg bg-white p-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={logoUrl} alt="Logo" className="max-h-full max-w-full object-contain" />
                  </span>
                )}
                <div>
                  <p className="text-lg font-bold">{org?.company_name ?? 'Instituição'}</p>
                  {org?.cnpj && <p className="text-sm opacity-80">CNPJ {formatDocument(org.cnpj)}</p>}
                </div>
              </div>

              <div>
                <p className="mb-3 text-sm opacity-80">Projeto para apresentação</p>
                <h1 className="text-4xl font-bold leading-tight">{project.title}</h1>
                <div className="mt-5 h-1 w-16" style={{ backgroundColor: onBrand, opacity: 0.7 }} />
                {coverLine.length > 0 && <p className="mt-5 text-base opacity-90">{coverLine.join(' · ')}</p>}
              </div>

              <div className="grid grid-cols-2 gap-6 border-t pt-5 text-sm" style={{ borderTopColor: `${onBrand}55` }}>
                {cover.has('value') && (
                  <div>
                    <p className="opacity-70">Valor do projeto</p>
                    <p className="text-xl font-semibold">{money(approved)}</p>
                  </div>
                )}
                {showPeriod && (
                  <div>
                    <p className="opacity-70">Vigência</p>
                    <p className="text-xl font-semibold">{date(project.start_date) || '?'} a {date(project.end_date) || '?'}</p>
                  </div>
                )}
                {showContact && (
                  <div className="col-span-2 opacity-80">
                    {[org?.address, formatPhone(org?.phone), org?.email].filter(Boolean).join(' · ')}
                  </div>
                )}
              </div>
            </header>

            <Block title="Introdução" text={text('introduction')} />
            <Block title="Objeto" text={project.object} />
            <Block title="Justificativa" text={text('justification')} />
            <Block title="Objetivo geral" text={text('general_objective')} />
            <Block title="Objetivos específicos" text={text('specific_objectives')} />
            <Block title="Público-alvo" text={audience} />
            <Block title="Local de execução" text={text('execution_location')} />

            {goals.length > 0 && (
              <section className="mb-6">
                <h2 className="mb-2 text-sm font-bold text-gray-900">Metas</h2>
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-gray-300 text-left text-xs text-gray-500">
                      <th className="py-1.5 pr-2">Meta</th><th className="pr-2">Indicador</th><th className="pr-2 text-right">Quantidade</th><th>Período</th>
                    </tr>
                  </thead>
                  <tbody>
                    {goals.map((g) => (
                      <tr key={g.id} className="break-inside-avoid border-b border-gray-100 align-top">
                        <td className="py-1.5 pr-2">{g.number}. {g.description}{g.execution_description ? <span className="block text-xs text-gray-500">{g.execution_description}</span> : null}</td>
                        <td className="pr-2 text-gray-600">{g.physical_indicator ?? '—'}</td>
                        <td className="pr-2 text-right tabular-nums">{num(g.quantity_planned)}{g.unit ? ` ${g.unit}` : ''}</td>
                        <td className="text-gray-600">{date(g.start_date) || '—'}{g.end_date ? ` a ${date(g.end_date)}` : ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}

            <Block title="Resultados esperados" text={text('expected_results')} />
            <Block title="Monitoramento e avaliação" text={text('monitoring_methods')} />

            <section className="mb-6 break-inside-avoid">
              <h2 className="mb-2 text-sm font-bold text-gray-900">Investimento</h2>
              <div className="grid grid-cols-3 gap-4 text-sm">
                <div><p className="text-xs text-gray-500">Valor do projeto</p><p className="font-semibold text-gray-900">{money(approved)}</p></div>
                {counterpart > 0 && <div><p className="text-xs text-gray-500">Contrapartida</p><p className="font-semibold text-gray-900">{money(counterpart)}</p></div>}
                {(project.start_date || project.end_date) && <div><p className="text-xs text-gray-500">Vigência</p><p className="font-semibold text-gray-900">{date(project.start_date) || '?'} a {date(project.end_date) || '?'}</p></div>}
              </div>
            </section>

            {items.length > 0 && (
              <section className="mb-6">
                <h2 className="mb-2 text-sm font-bold text-gray-900">Orçamento</h2>
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-gray-300 text-left text-xs text-gray-500">
                      <th className="py-1.5 pr-2">Item</th><th className="pr-2 text-right">Qtd.</th><th className="pr-2 text-right">Valor unit.</th><th className="text-right">Total</th>
                    </tr>
                  </thead>
                  {[...byCategory.entries()].map(([cat, list]) => (
                    <tbody key={cat}>
                      <tr><td colSpan={4} className="pt-3 text-xs font-semibold text-gray-600">{cat}</td></tr>
                      {list.map((it) => (
                        <tr key={it.id} className="break-inside-avoid border-b border-gray-100">
                          <td className="py-1 pr-2">{it.item_name}</td>
                          <td className="pr-2 text-right tabular-nums">{num(it.quantity_planned)}{it.unit ? ` ${it.unit}` : ''}</td>
                          <td className="pr-2 text-right tabular-nums">{money(Number(it.unit_value_planned))}</td>
                          <td className="text-right tabular-nums">{money(Number(it.quantity_planned) * Number(it.unit_value_planned))}</td>
                        </tr>
                      ))}
                    </tbody>
                  ))}
                  <tbody>
                    <tr className="font-bold"><td colSpan={3} className="pt-3 text-right">Total do orçamento</td><td className="pt-3 text-right tabular-nums">{money(totalItems)}</td></tr>
                  </tbody>
                </table>
              </section>
            )}

            {disb.length > 0 && (
              <section className="mb-6 break-inside-avoid">
                <h2 className="mb-2 text-sm font-bold text-gray-900">Cronograma de desembolso</h2>
                <table className="w-full border-collapse text-sm">
                  <thead><tr className="border-b border-gray-300 text-left text-xs text-gray-500"><th className="py-1.5">Mês</th><th className="text-right">Repasse</th><th className="text-right">Contrapartida</th></tr></thead>
                  <tbody>
                    {disb.map((d) => (
                      <tr key={d.id} className="border-b border-gray-100"><td className="py-1 capitalize">{MONTHS[d.month - 1]}/{d.year}</td><td className="text-right tabular-nums">{money(Number(d.value_grantor))}</td><td className="text-right tabular-nums">{Number(d.value_counterpart) > 0 ? money(Number(d.value_counterpart)) : '—'}</td></tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}

            <Block title="Contrapartida" text={text('counterpart_description')} />
            <Block title="Capacidade técnica e operacional" text={text('technical_capacity')} />
            <Block title="Demais informações" text={text('other_information')} />

            <footer className="mt-10 border-t border-gray-200 pt-3 text-xs text-gray-500">
              {org?.company_name ?? 'Instituição'}
              {org?.cnpj ? ` · CNPJ ${formatDocument(org.cnpj)}` : ''}
              {org?.phone ? ` · ${formatPhone(org.phone)}` : ''}
              {org?.email ? ` · ${org.email}` : ''}
            </footer>
          </td></tr></tbody>
        </table>
      </div>
    </>
  );
}
