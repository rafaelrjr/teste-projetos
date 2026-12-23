import type { BudgetItem, Project, ProjectDisbursement, ProjectGoal } from '@/lib/types/projeto';
import { MONTHS } from '@/lib/utils/metas';

// Roteiro de preenchimento dos portais de parcerias: a ordem e os nomes dos campos de cada
// sistema, com o texto já montado a partir dos dados do projeto, para copiar e colar.
// Fontes: manual do GovGestão (Projeto e Plano de Trabalho), editais FIA/FEI da SAS-SC (SIGEF)
// e tutoriais do Transferegov. Os portais mudam; confira sempre com a tela do sistema e o edital.

export type PortalKey = 'govgestao' | 'sigef' | 'transferegov';

export const PORTALS: Record<PortalKey, { label: string; description: string }> = {
  govgestao: { label: 'GovGestão', description: 'Parcerias e emendas municipais (Itajaí e outros municípios).' },
  sigef: { label: 'SIGEF/SC', description: 'Editais do FEI e do FIA e emendas estaduais de Santa Catarina.' },
  transferegov: { label: 'Transferegov', description: 'Emendas e convênios federais.' },
};

export type PortalCtx = {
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
  value: (c: PortalCtx) => string;
};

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

export const PORTAL_FIELDS: Record<PortalKey, { section: string; fields: PortalField[] }[]> = {
  govgestao: [
    {
      section: 'Cadastro do projeto',
      fields: [
        COMMON.titulo,
        { label: 'Vlr. Recur. Parceria', required: true, value: COMMON.valor.value },
        { label: 'Valor dos Recursos de Contrapartida', hint: 'Só preencha se o plano usa contrapartida. Nos editais de Itaja\u00ed o campo "Recursos Próprios" fica em branco.', value: (c) => (Number(c.project.counterpart_value) > 0 ? money(Number(c.project.counterpart_value)) : '') },
      ],
    },
    {
      section: 'Plano de trabalho',
      fields: [
        { label: 'Objeto do Projeto / Descrição da Realidade', required: true, hint: 'Nos editais de Itaja\u00ed começa com "CATEGORIA:".', value: objectoCategoria },
        { label: 'Justificativa', required: true, hint: 'Indique claramente o público-alvo.', value: (c) => [t(c.project.justification), t(c.project.target_audience) ? `Público-alvo: ${t(c.project.target_audience)}` : ''].filter(Boolean).join('\n\n') },
        { label: 'Objetivos Gerais', required: true, value: (c) => t(c.project.general_objective) },
        { label: 'Objetivos Específicos', required: true, value: (c) => t(c.project.specific_objectives) },
        { label: 'Metas (Dados da Meta)', required: true, hint: 'Número, descrição, indicador físico, quantidade total, início e término.', value: goalsText },
        { label: 'Execução e Monitoramento da meta', required: true, hint: 'Descrição da execução e dos métodos de monitoramento e aferição.', value: monitoringText },
        { label: 'Demais Informações Pertinentes', value: (c) => t(c.project.other_information) },
        { label: 'Cronograma de Desembolso', hint: 'Ano, mês, valor do convênio e valor de contrapartida. O total não pode passar do valor do projeto.', value: disbursementText },
        { label: 'Plano de Aplicação (por natureza da despesa)', required: true, hint: 'Preencha "Concedente"; "Convenente" fica em branco se não há contrapartida.', value: applicationText },
        { label: 'Plano de Aplicação: Itens de Despesa', hint: 'Só quando o edital exige o detalhamento por item.', value: itemsText },
      ],
    },
  ],
  sigef: [
    {
      section: 'Proposta / plano de trabalho',
      fields: [
        { label: 'Objeto e finalidade', required: true, value: objectoCategoria },
        { label: 'Realidade a modificar (justificativa)', required: true, hint: 'Mostre a ligação entre a realidade, o projeto e as metas.', value: (c) => t(c.project.justification) },
        { label: 'Público-alvo', required: true, value: (c) => [t(c.project.target_audience), c.project.beneficiaries_planned ? `Beneficiários previstos: ${num(c.project.beneficiaries_planned)}` : ''].filter(Boolean).join('\n') },
        { label: 'Local / região de execução', required: true, value: (c) => t(c.project.execution_location) },
        { label: 'Metas (forma, período, parâmetros de aferição, etapas e custos)', required: true, value: (c) => [goalsText(c), monitoringText(c)].filter(Boolean).join('\n\n') },
        { label: 'Resultados esperados e benefícios sociais e/ou econômicos', required: true, value: (c) => t(c.project.expected_results) },
        { label: 'Orçamento: valor total, repasse solicitado e demais recursos', required: true, value: (c) => `Repasse solicitado: ${money(Number(c.project.approved_value))}\nContrapartida: ${money(Number(c.project.counterpart_value))}\nValor total: ${money(Number(c.project.approved_value) + Number(c.project.counterpart_value))}\n\n${applicationText(c)}` },
        { label: 'Itens e custos (memória de cálculo)', hint: 'Anexe também a pesquisa de preços.', value: itemsText },
        COMMON.contrapartida,
        { label: 'Cronograma financeiro', required: true, value: disbursementText },
        { label: 'Capacidade técnica e operacional', required: true, hint: 'Relatório de atividades dos últimos 36 meses, estrutura e pessoal.', value: (c) => t(c.project.technical_capacity) },
        { label: 'Demais informações (previsão de receitas, doação de bens, CMDCA)', value: (c) => t(c.project.other_information) },
      ],
    },
  ],
  transferegov: [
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
  ],
};

export function portalFieldStatus(portal: PortalKey, ctx: PortalCtx) {
  const rows = PORTAL_FIELDS[portal].flatMap((s) => s.fields);
  const required = rows.filter((f) => f.required);
  const missing = required.filter((f) => !f.value(ctx).trim());
  return { total: required.length, missing: missing.map((f) => f.label) };
}
