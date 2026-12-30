import type { BudgetItem, Project, ProjectDisbursement, ProjectGoal } from '@/lib/types/projeto';
import { MONTHS } from '@/lib/utils/metas';
import type { SigefExtras } from '@/lib/utils/sigef-campos';

// Roteiro de preenchimento dos portais de parcerias: a ordem e os nomes dos campos de cada
// sistema, com o texto já montado a partir dos dados do projeto, para copiar e colar.
// SIGEF/SC (abas e campos) e GovGestão (sequência) conferidos com telas e passo a passo de uma
// instituição usuária em dez/2026. Outras fontes: manual do GovGestão (Projeto e Plano de Trabalho), editais FIA/FEI da SAS-SC (SIGEF)
// e tutoriais do Transferegov. Os portais mudam; confira sempre com a tela do sistema e o edital.

export type PortalKey = 'govgestao' | 'sigef' | 'transferegov';

export const PORTALS: Record<PortalKey, { label: string; description: string }> = {
  govgestao: { label: 'GovGestão', description: 'Parcerias e emendas municipais (Itajaí e outros municípios).' },
  sigef: { label: 'SIGEF/SC', description: 'Editais do FEI e do FIA e emendas estaduais de Santa Catarina.' },
  transferegov: { label: 'Transferegov', description: 'Emendas e convênios federais.' },
};

export type PortalCtx = {
  extras?: SigefExtras | null;
  project: Project;
  goals: ProjectGoal[];
  disbursements: ProjectDisbursement[];
  budgetItems: BudgetItem[];
  categoryLabels: Record<string, string>;
  fundingName?: string | null;
};

export type PortalField = {
  label: string;
  hint?: string;
  required?: boolean;
  // Passo feito direto no portal: só a orientação, sem texto para copiar.
  manual?: boolean;
  value: (c: PortalCtx) => string;
};

export type PortalSection = { section: string; fields: PortalField[] };

const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (v: number) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
const dt = (d: string | null) => (d ? new Date(d + 'T00:00:00').toLocaleDateString('pt-BR') : '');
const t = (v: string | null | undefined) => (v ?? '').trim();

function goalsText(c: PortalCtx) {
  return c.goals
    .map((g) => {
      const parts = [
        `Meta ${g.number}: ${g.description}`,
        g.physical_indicator ? `Indicador físico: ${g.physical_indicator}` : null,
        `Quantidade: ${num(g.quantity_planned)}${g.unit ? ` ${g.unit}` : ''}`,
        g.start_date || g.end_date ? `Período: ${dt(g.start_date) || '?'} a ${dt(g.end_date) || '?'}` : null,
      ];
      return parts.filter(Boolean).join('\n');
    })
    .join('\n\n');
}

function monitoringText(c: PortalCtx) {
  const perGoal = c.goals
    .filter((g) => t(g.execution_description) || t(g.verification_means))
    .map((g) => `Meta ${g.number}${t(g.execution_description) ? `\nExecução: ${t(g.execution_description)}` : ''}${t(g.verification_means) ? `\nMonitoramento / meio de verificação: ${t(g.verification_means)}` : ''}`)
    .join('\n\n');
  return [t(c.project.monitoring_methods), perGoal].filter(Boolean).join('\n\n');
}

function disbursementText(c: PortalCtx) {
  return c.disbursements
    .slice()
    .sort((a, b) => a.year * 12 + a.month - (b.year * 12 + b.month))
    .map((d) => `${MONTHS[d.month - 1]}/${d.year}: repasse ${money(Number(d.value_grantor))}${Number(d.value_counterpart) ? `; contrapartida ${money(Number(d.value_counterpart))}` : ''}`)
    .join('\n');
}

function applicationText(c: PortalCtx) {
  const byCat = new Map<string, number>();
  for (const b of c.budgetItems) {
    const k = c.categoryLabels[b.category] ?? b.category;
    byCat.set(k, (byCat.get(k) ?? 0) + Number(b.quantity_planned) * Number(b.unit_value_planned));
  }
  return [...byCat.entries()].map(([k, v]) => `${k}: ${money(v)}`).join('\n');
}

function itemsText(c: PortalCtx) {
  return c.budgetItems
    .map((b) => `${b.item_name} — ${num(b.quantity_planned)}${b.unit ? ` ${b.unit}` : ''} × ${money(Number(b.unit_value_planned))} = ${money(Number(b.quantity_planned) * Number(b.unit_value_planned))} (${c.categoryLabels[b.category] ?? b.category})`)
    .join('\n');
}

const objectoCategoria = (c: PortalCtx) => t(c.project.object);

const COMMON = {
  titulo: { label: 'Título do projeto', required: true, value: (c: PortalCtx) => t(c.project.title) },
  valor: { label: 'Valor dos recursos da parceria', required: true, value: (c: PortalCtx) => money(Number(c.project.approved_value)) },
  contrapartida: {
    label: 'Contrapartida',
    hint: 'Só se houver. Descreva também bens e serviços não financeiros.',
    value: (c: PortalCtx) =>
      Number(c.project.counterpart_value) > 0 || t(c.project.counterpart_description)
        ? [Number(c.project.counterpart_value) > 0 ? money(Number(c.project.counterpart_value)) : '', t(c.project.counterpart_description)].filter(Boolean).join('\n')
        : '',
  },
};

// Valor sem "R$", pronto para colar no campo do portal.
const plain = (v: number) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const counterpartValue = (c: PortalCtx) => Number(c.project.counterpart_value) || 0;

const fixed = (label: string, text: string, extra: Partial<PortalField> = {}): PortalField => ({ label, value: () => text, ...extra });
const manual = (label: string, hint: string): PortalField => ({ label, hint, manual: true, value: () => '' });

const goals = (c: PortalCtx) => c.goals.slice().sort((a, b) => a.number - b.number);

// Natureza da despesa a partir da categoria do item.
function nature(c: PortalCtx, b: BudgetItem): 'pessoal' | 'correntes' | 'investimento' {
  if (/pessoal|sal[aá]rio|encargo/i.test(c.categoryLabels[b.category] ?? b.category)) return 'pessoal';
  return b.category === 'permanente' || b.category === 'obra' ? 'investimento' : 'correntes';
}
const NATURE_LABEL = { pessoal: 'Despesas com pessoal e encargos', correntes: 'Outras despesas correntes', investimento: 'Despesas com investimento' } as const;
const planned = (b: BudgetItem) => Number(b.quantity_planned) * Number(b.unit_value_planned);

function byMonth(c: PortalCtx) {
  const m = new Map<string, { year: number; month: number; grantor: number; counterpart: number }>();
  for (const d of c.disbursements) {
    const k = `${d.year}-${String(d.month).padStart(2, '0')}`;
    const cur = m.get(k) ?? { year: d.year, month: d.month, grantor: 0, counterpart: 0 };
    cur.grantor += Number(d.value_grantor);
    cur.counterpart += Number(d.value_counterpart);
    m.set(k, cur);
  }
  return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, v]) => v);
}

function govgestao(c: PortalCtx): PortalSection[] {
  const p = c.project;
  const natures = (['pessoal', 'correntes', 'investimento'] as const)
    .map((n) => ({ n, items: c.budgetItems.filter((b) => nature(c, b) === n) }))
    .filter((x) => x.items.length);
  const list = goals(c);
  return [
    { section: 'Antes de começar: cadastro do projeto', fields: [
      COMMON.titulo,
      { label: 'Vlr. Recur. Parceria', required: true, value: COMMON.valor.value },
      { label: 'Valor dos Recursos de Contrapartida', hint: 'Só preencha se o plano usa contrapartida.', value: () => (counterpartValue(c) > 0 ? money(counterpartValue(c)) : '') },
    ] },
    { section: '1 a 4. Tela inicial', fields: [
      { label: '1. Objetivo / Descrição da realidade', required: true, hint: 'Nos editais de Itajaí começa com "CATEGORIA:".', value: objectoCategoria },
      { label: '2. Justificativa', required: true, hint: 'Indique claramente o público-alvo.', value: () => [t(p.justification), t(p.target_audience) ? `Público-alvo: ${t(p.target_audience)}` : ''].filter(Boolean).join('\n\n') },
      { label: '3. Objetivos Gerais', required: true, value: () => t(p.general_objective) },
      { label: '4. Objetivos Específicos', required: true, value: () => t(p.specific_objectives) },
    ] },
    ...(list.length ? list : [null]).map((g): PortalSection => ({
      section: g ? `5. Ações/Metas/Monitoramento: meta ${g.number}` : '5. Ações/Metas/Monitoramento e avaliação',
      fields: g ? [
        fixed('Aba 1: Descrever a ação', t(g.description), { required: true }),
        manual('Aba 1: Observações adicionais', 'Campo facultativo.'),
        fixed('Aba 1: Data de início', dt(g.start_date), { required: true }),
        fixed('Aba 1: Data de término', dt(g.end_date), { required: true }),
        fixed('Aba 1: Indicador físico', t(g.physical_indicator), { required: true, hint: 'No portal é uma lista: escolha a opção mais próxima.' }),
        fixed('Aba 1: Quantidade total', num(g.quantity_planned), { required: true }),
        fixed('Aba 2: Descrição da execução e cumprimento da ação', t(g.execution_description), { required: true }),
        fixed('Aba 2: Métodos de monitoramento e aferição', t(g.verification_means) || t(p.monitoring_methods), { required: true }),
      ] : [fixed('Metas', '', { required: true })],
    })),
    { section: '6. Demais informações', fields: [{ label: 'Demais Informações Pertinentes', value: () => t(p.other_information) }] },
    ...natures.map(({ n, items }): PortalSection => ({
      section: `7. Plano de aplicação: ${NATURE_LABEL[n]}`,
      fields: [
        fixed('Natureza da despesa', NATURE_LABEL[n], { hint: 'Sugerida pela categoria dos itens: confira.' }),
        fixed('Valor total (concedente)', plain(items.reduce((s, b) => s + planned(b), 0)), { required: true, hint: counterpartValue(c) > 0 ? 'Se parte destes itens for contrapartida, separe o valor.' : undefined }),
        fixed('Itens da despesa', itemsText({ ...c, budgetItems: items }), { required: true }),
      ],
    })),
    ...(natures.length ? [] : [{ section: '7. Plano de aplicação', fields: [fixed('Natureza e itens da despesa', '', { required: true })] }]),
    { section: '8. Cronograma de desembolso', fields: byMonth(c).length
      ? byMonth(c).map((d) => fixed(`${MONTHS[d.month - 1]}/${d.year}`, plain(d.grantor), { hint: `Ano ${d.year}, mês ${MONTHS[d.month - 1]}.${d.counterpart ? ` Contrapartida: ${plain(d.counterpart)}.` : ''}` }))
      : [fixed('Ano, mês e valor do repasse', '')] },
    { section: '9 a 13. Para finalizar', fields: [
      manual('9. Plano de trabalho', 'O portal gera sozinho com o que foi preenchido. Confira.'),
      manual('10. Ofício ao concedente', 'O portal gera sozinho.'),
      manual('11. Assinaturas adicionais', 'Solicite pelo próprio portal.'),
      manual('12. Documentos', 'Anexe e confira.'),
      manual('13. Finalizar', 'Finalize e encaminhe para avaliação.'),
    ] },
  ];
}

function sigef(c: PortalCtx): PortalSection[] {
  const p = c.project;
  const list = goals(c);
  const months = byMonth(c);
  const cp = counterpartValue(c);
  // Campos preenchidos no quadro "Campos do SIGEF".
  const item = new Map((c.extras?.items ?? []).map((i) => [i.id, i]));
  const steps = new Map((c.extras?.goals ?? []).map((g) => [g.id, t(g.steps)]));
  const financial = c.extras?.project.counterpart_financial;
  const goods = c.extras?.project.counterpart_goods;
  const isCapital = (b: BudgetItem) => {
    const type = item.get(b.id)?.expense_type;
    return type ? type === 'Despesa de capital' : nature(c, b) === 'investimento';
  };
  const capital = c.budgetItems.filter(isCapital).reduce((s, b) => s + planned(b), 0);
  const current = c.budgetItems.reduce((s, b) => s + planned(b), 0) - capital;
  return [
    { section: 'Aba Identificação', fields: [
      manual('Programa Transferência', 'Busque pela lupa o programa do edital ou da emenda.'),
      manual('Agência Banco do Brasil (com DV)', 'Agência da conta do projeto.'),
      fixed('Data Início Execução', dt(p.start_date), { required: true }),
      fixed('Data Término Execução', dt(p.end_date), { required: true }),
      manual('Data Início e Término do Evento', 'Só quando o projeto é um evento.'),
    ] },
    { section: 'Aba Descrição', fields: [
      COMMON.titulo,
      { label: 'Objeto/Finalidade', required: true, value: objectoCategoria },
      { label: 'Objetivo/Resultados Esperados', required: true, value: () => [t(p.general_objective), t(p.specific_objectives), t(p.expected_results)].filter(Boolean).join('\n\n') },
      { label: 'Descrição da Realidade', required: true, value: () => t(p.justification) },
      { label: 'Público Alvo', required: true, value: () => [t(p.target_audience), p.beneficiaries_planned ? `Beneficiários previstos: ${num(p.beneficiaries_planned)}` : ''].filter(Boolean).join('\n') },
      { label: 'Capacidade Técnica', value: () => t(p.technical_capacity) },
      { label: 'Local/Região Execução', required: true, value: () => t(p.execution_location) },
    ] },
    { section: 'Aba Interveniente', fields: [manual('Interveniente (CNPJ e nome)', 'Só se houver outra entidade participando.')] },
    { section: 'Aba Recursos', fields: [
      fixed('Valor Global', plain(Number(p.approved_value) + cp), { required: true }),
      fixed('Valor Repasse', plain(Number(p.approved_value)), { required: true }),
      fixed('Valor Contrapartida', plain(cp)),
      fixed('Valor Contrapartida Financeira', financial != null ? plain(Number(financial)) : cp > 0 ? '' : '0,00', { required: true, hint: 'Preencha em "Campos do SIGEF".' }),
      fixed('Valor Contrapartida Bens e Serviços', goods != null ? plain(Number(goods)) : cp > 0 ? '' : '0,00', { required: true }),
      manual('Demais Recursos', 'Outros parceiros que ajudam a pagar: nome, identificação, tipo e valor.'),
    ] },
    ...(list.length ? list : [null]).map((g): PortalSection => ({
      section: g ? `Aba Metas: meta ${g.number}` : 'Aba Metas',
      fields: g ? [
        fixed('Descrição', t(g.description), { required: true }),
        fixed('Data Início', dt(g.start_date), { required: true }),
        fixed('Data Fim', dt(g.end_date), { required: true }),
        fixed('Forma de Execução', t(g.execution_description)),
        fixed('Parâmetros de Aferição', [t(g.verification_means), t(g.physical_indicator) ? `Indicador: ${t(g.physical_indicator)} — ${num(g.quantity_planned)}${g.unit ? ` ${g.unit}` : ''}` : ''].filter(Boolean).join('\n')),
        fixed('Etapas', steps.get(g.id) ?? '', { required: true, hint: 'Inclua uma por vez no botão +. Preencha em "Campos do SIGEF".' }),
      ] : [fixed('Metas', '', { required: true })],
    })),
    ...(c.budgetItems.length ? c.budgetItems : [null]).map((b, i): PortalSection => ({
      section: b ? `Aba Despesas: item ${i + 1} de ${c.budgetItems.length}` : 'Aba Despesas',
      fields: b ? [
        fixed('Material/Serviço/Obra', b.item_name, { required: true }),
        fixed('Classificação Orçamentária', t(item.get(b.id)?.budget_code), { hint: `No SIGEF, busque pela lupa. Categoria deste item: ${c.categoryLabels[b.category] ?? b.category}.` }),
        fixed('Tipo Despesa', item.get(b.id)?.expense_type ?? '', { required: true, hint: 'Escolha na lista a opção equivalente.' }),
        fixed('Recurso', item.get(b.id)?.resource_source ?? '', { required: true, hint: 'Escolha na lista a opção equivalente.' }),
        fixed('Unidade Medida', t(b.unit), { required: true }),
        fixed('Quantidade', num(b.quantity_planned), { required: true }),
        fixed('Valor Unitário', plain(Number(b.unit_value_planned)), { required: true, hint: `Valor total do item: ${plain(planned(b))}.` }),
      ] : [fixed('Itens do orçamento', '', { required: true })],
    })),
    { section: 'Aba Doação', fields: [manual('Beneficiados', 'Só quando o projeto doa bens a pessoas.')] },
    { section: 'Aba Cronograma', fields: [
      manual('Despesa e Ano', `Lance um quadro por tipo de despesa e por ano. No orçamento: correntes ${plain(current)} e capital ${plain(capital)}.`),
      ...(months.length
        ? months.map((d) => fixed(`${MONTHS[d.month - 1]}/${d.year} — Repasse`, plain(d.grantor), { hint: d.counterpart ? `Contrapartida Financeira: ${plain(d.counterpart)}.` : undefined }))
        : [fixed('Repasse por mês', '', { required: true })]),
    ] },
    { section: 'Aba Observações', fields: [{ label: 'Observação', value: () => t(p.other_information) }] },
    { section: 'Aba Documentos', fields: [manual('Anexos', 'Anexe os documentos que o edital pede e salve a proposta.')] },
  ];
}

function transferegov(): PortalSection[] {
  return [
    {
      section: 'Proposta e plano de trabalho',
      fields: [
        { label: 'Objeto', required: true, value: objectoCategoria },
        { label: 'Justificativa / problema público', required: true, hint: 'Diagnóstico, território, público beneficiário e dados disponíveis.', value: (c) => [t(c.project.justification), t(c.project.target_audience) ? `Público beneficiário: ${t(c.project.target_audience)}` : ''].filter(Boolean).join('\n\n') },
        { label: 'Objetivo geral e específicos', value: (c) => [t(c.project.general_objective), t(c.project.specific_objectives)].filter(Boolean).join('\n\n') },
        { label: 'Valor global, repasse e contrapartida', required: true, value: (c) => `Repasse: ${money(Number(c.project.approved_value))}\nContrapartida: ${money(Number(c.project.counterpart_value))}\nValor global: ${money(Number(c.project.approved_value) + Number(c.project.counterpart_value))}` },
        { label: 'Vigência', required: true, value: (c) => (c.project.start_date || c.project.end_date ? `${dt(c.project.start_date) || '?'} a ${dt(c.project.end_date) || '?'}` : '') },
      ],
    },
    {
      section: 'Cronograma físico (metas e etapas)',
      fields: [
        { label: 'Metas: especificação, unidade de fornecimento, quantidade, valor, datas', required: true, hint: 'A soma das etapas não pode passar do valor da meta. Datas dentro da vigência.', value: goalsText },
        { label: 'Local de execução (endereço, CEP, município, UF)', value: (c) => t(c.project.execution_location) },
        { label: 'Indicadores e evidências planejadas', value: monitoringText },
        { label: 'Resultados esperados', value: (c) => t(c.project.expected_results) },
      ],
    },
    {
      section: 'Cronograma de desembolso e plano de aplicação',
      fields: [
        { label: 'Cronograma de desembolso', required: true, value: disbursementText },
        { label: 'Plano de aplicação detalhado', required: true, hint: 'Item, natureza da despesa, quantidade, valor unitário e total, ligado à meta.', value: itemsText },
        { label: 'Plano de aplicação por natureza', value: applicationText },
      ],
    },
  ];
}

const BUILD: Record<PortalKey, (c: PortalCtx) => PortalSection[]> = { govgestao, sigef, transferegov };

export const portalSections = (portal: PortalKey, ctx: PortalCtx) => BUILD[portal](ctx);

export function portalFieldStatus(portal: PortalKey, ctx: PortalCtx) {
  const required = portalSections(portal, ctx).flatMap((s) => s.fields.filter((f) => f.required).map((f) => ({ f, s: s.section })));
  const missing = required.filter(({ f }) => !f.value(ctx).trim()).map(({ f, s }) => (/meta \d|item \d/.test(s) ? `${f.label} (${s.replace(/^.*?: /, '')})` : f.label));
  return { total: required.length, missing };
}
