'use server';

import { requiredAmount } from '@/lib/utils/required-amount';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { currentUserIsStaff } from '@/lib/auth/is-staff';
import { friendlyError } from '@/lib/utils/errors';
import { reserveAiUse } from '@/lib/ai/usage';
import { getGeminiModel, generateContentWithRetry, friendlyAiError } from '@/lib/ai/gemini';
import { getInstitutionDescription } from '@/lib/ai/institution';
import { GOAL_STATUS_KEYS } from '@/lib/utils/metas';

// Aceita "12.500,00", "12500,50" e "12500.50".
const decimal = (max: number) =>
  z.preprocess((v) => {
    if (typeof v !== 'string') return v;
    const t = v.trim();
    if (!t) return 0;
    return t.includes(',') ? Number(t.replace(/\./g, '').replace(',', '.')) : Number(t);
  }, z.number({ message: 'Número inválido' }).min(0).max(max));

const NO_PERMISSION = 'Seu perfil não permite alterar este projeto. Peça ao administrador ou gestor da sua instituição.';

export type PlanFormState = { error?: string; message?: string; errors?: Record<string, string[]> };

// ---------------------------------------------------------------- plano (textos)
const PLAN_FIELDS = [
  'introduction',
  'justification',
  'general_objective',
  'specific_objectives',
  'target_audience',
  'execution_location',
  'expected_results',
  'monitoring_methods',
  'technical_capacity',
  'counterpart_description',
  'other_information',
] as const;

export async function savePlan(_prev: PlanFormState, formData: FormData): Promise<PlanFormState> {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };
  const projectId = z.string().uuid().safeParse(formData.get('project_id'));
  if (!projectId.success) return { error: 'Projeto não identificado.' };

  const patch: Record<string, string | number | null> = {};
  for (const f of PLAN_FIELDS) {
    const v = String(formData.get(f) ?? '').trim().slice(0, 8000);
    patch[f] = v || null;
  }
  const b = String(formData.get('beneficiaries_planned') ?? '').replace(/\D/g, '');
  patch.beneficiaries_planned = b ? Math.min(Number(b), 100_000_000) : null;
  const objectText = String(formData.get('object') ?? '').trim().slice(0, 5000);
  patch.object = objectText || null;

  const supabase = await createClient();
  const { error } = await supabase.from('projects').update(patch).eq('id', projectId.data);
  if (error) return { error: `Erro ao salvar: ${friendlyError(error)}` };
  revalidatePath(`/projetos/${projectId.data}`);
  return { message: 'Plano de trabalho salvo.' };
}

// ---------------------------------------------------------------- metas
const goalSchema = z.object({
  project_id: z.string().uuid(),
  goal_id: z.string().uuid().optional().or(z.literal('')),
  number: z.coerce.number().int().min(1).max(999),
  description: z.string().min(1, 'Descreva a meta').max(2000),
  physical_indicator: z.string().max(500).optional(),
  unit: z.string().max(60).optional(),
  quantity_planned: decimal(999_999_999),
  start_date: z.string().optional(),
  end_date: z.string().optional(),
  execution_description: z.string().max(4000).optional(),
  verification_means: z.string().max(2000).optional(),
});

const blank = (v: string | undefined) => (v && v.trim() ? v.trim() : null);

export async function saveGoal(_prev: PlanFormState, formData: FormData): Promise<PlanFormState> {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };
  const parsed = goalSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { errors: parsed.error.flatten().fieldErrors };
  const d = parsed.data;
  if (d.start_date && d.end_date && d.end_date < d.start_date) return { errors: { end_date: ['A data final não pode ser anterior à inicial.'] } };

  const row = {
    project_id: d.project_id,
    number: d.number,
    description: d.description.trim(),
    physical_indicator: blank(d.physical_indicator),
    unit: blank(d.unit),
    quantity_planned: d.quantity_planned,
    start_date: blank(d.start_date),
    end_date: blank(d.end_date),
    execution_description: blank(d.execution_description),
    verification_means: blank(d.verification_means),
  };
  const supabase = await createClient();
  const { error } = d.goal_id
    ? await supabase.from('project_goals').update(row).eq('id', d.goal_id)
    : await supabase.from('project_goals').insert(row);
  if (error) return { error: `Erro ao salvar a meta: ${friendlyError(error)}` };
  revalidatePath(`/projetos/${d.project_id}`);
  return { message: d.goal_id ? 'Meta atualizada.' : 'Meta adicionada.' };
}

// Acompanhamento da execução: quanto já foi feito, situação e observações do resultado.
export async function updateGoalProgress(input: {
  goalId: string;
  projectId: string;
  quantityAchieved: number;
  status: string;
  resultNotes: string;
}): Promise<{ error?: string }> {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };
  if (!(GOAL_STATUS_KEYS as string[]).includes(input.status)) return { error: 'Situação inválida.' };
  const q = Number(input.quantityAchieved);
  if (!Number.isFinite(q) || q < 0 || q > 999_999_999) return { error: 'Quantidade inválida.' };
  const supabase = await createClient();
  const { error } = await supabase
    .from('project_goals')
    .update({ quantity_achieved: q, status: input.status, result_notes: input.resultNotes.trim().slice(0, 4000) || null })
    .eq('id', input.goalId)
    .eq('project_id', input.projectId);
  if (error) return { error: friendlyError(error) };
  revalidatePath(`/projetos/${input.projectId}`);
  return {};
}

export async function deleteGoal(goalId: string, projectId: string): Promise<{ error?: string }> {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };
  const supabase = await createClient();
  const { error } = await supabase.from('project_goals').delete().eq('id', goalId).eq('project_id', projectId);
  if (error) return { error: friendlyError(error) };
  revalidatePath(`/projetos/${projectId}`);
  return {};
}

// ---------------------------------------------------------------- cronograma de desembolso
const disbSchema = z.object({
  project_id: z.string().uuid(),
  year: z.coerce.number().int().min(2000).max(2100),
  month: z.coerce.number().int().min(1).max(12),
  value_grantor: requiredAmount(),
  value_counterpart: decimal(9_999_999_999),
});

export async function saveDisbursement(_prev: PlanFormState, formData: FormData): Promise<PlanFormState> {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };
  const parsed = disbSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { errors: parsed.error.flatten().fieldErrors };
  const supabase = await createClient();
  const { error } = await supabase.from('project_disbursements').insert(parsed.data);
  if (error) return { error: `Erro ao salvar: ${friendlyError(error)}` };
  revalidatePath(`/projetos/${parsed.data.project_id}`);
  return { message: 'Parcela adicionada.' };
}

export async function setDisbursementReceived(id: string, projectId: string, received: boolean): Promise<{ error?: string }> {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };
  const supabase = await createClient();
  const { error } = await supabase.from('project_disbursements').update({ received }).eq('id', id).eq('project_id', projectId);
  if (error) return { error: friendlyError(error) };
  revalidatePath(`/projetos/${projectId}`);
  return {};
}

export async function deleteDisbursement(id: string, projectId: string): Promise<{ error?: string }> {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };
  const supabase = await createClient();
  const { error } = await supabase.from('project_disbursements').delete().eq('id', id).eq('project_id', projectId);
  if (error) return { error: friendlyError(error) };
  revalidatePath(`/projetos/${projectId}`);
  return {};
}

// ---------------------------------------------------------------- IA para os textos do plano
const FIELD_GUIDE: Record<string, string> = {
  introduction: 'Introdução do projeto: apresentação curta da instituição e do projeto, em 1 ou 2 parágrafos, para abrir o documento de apresentação a financiadores.',
  object: 'Objeto do projeto: o que será feito, de forma específica e delimitada, com a finalidade.',
  justification: 'Justificativa / realidade a modificar: o problema ou a necessidade, o público afetado, o território e por que o projeto resolve.',
  general_objective: 'Objetivo geral: uma frase com o propósito central do projeto, começando com um verbo no infinitivo.',
  specific_objectives: 'Objetivos específicos: lista curta (3 a 5) de mudanças ou entregas, cada uma com verbo no infinitivo, uma por linha.',
  target_audience: 'Público-alvo: quem é beneficiado, perfil e forma de seleção.',
  execution_location: 'Local de execução: endereço, bairro, município e UF, somente se constar nos dados.',
  expected_results: 'Resultados esperados e benefícios sociais e/ou econômicos, mensuráveis quando os dados permitirem.',
  monitoring_methods: 'Métodos de monitoramento e aferição do cumprimento das metas: registros, listas de presença, fotos, notas fiscais, relatórios.',
  technical_capacity: 'Capacidade técnica e operacional da instituição: experiência, estrutura e equipe, somente com o que consta nos dados.',
  counterpart_description: 'Contrapartida: o que a instituição oferece em bens e serviços, com valores estimados se constarem nos dados.',
  other_information: 'Demais informações pertinentes ao plano de trabalho.',
};

export async function suggestPlanText(input: { projectId: string; field: string; currentText: string }): Promise<{ text?: string; error?: string }> {
  if (!(await currentUserIsStaff())) return { error: 'Seu perfil não permite usar a IA. Peça ao administrador ou gestor.' };
  const guide = FIELD_GUIDE[input.field];
  if (!guide) return { error: 'Campo não identificado.' };

  const supabase = await createClient();
  const { data: p, error } = await supabase
    .from('projects')
    .select(
      'title, object, introduction, justification, general_objective, specific_objectives, target_audience, beneficiaries_planned, execution_location, expected_results, granting_partner, start_date, end_date, approved_value, counterpart_value, funding_sources(name), budget_items(item_name, quantity_planned, unit), project_goals(number, description, physical_indicator, quantity_planned, unit)'
    )
    .eq('id', input.projectId)
    .single();
  if (error || !p) return { error: 'Projeto não encontrado.' };

  const usage = await reserveAiUse('gerador');
  if (usage.error) return { error: usage.error };

  const fs = p.funding_sources as { name: string } | { name: string }[] | null;
  const fundingName = Array.isArray(fs) ? fs[0]?.name : fs?.name;
  const items = (p.budget_items ?? []) as { item_name: string; quantity_planned: number; unit: string | null }[];
  const goals = (p.project_goals ?? []) as { number: number; description: string; physical_indicator: string | null; quantity_planned: number; unit: string | null }[];
  const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  const dados = [
    `Título: ${p.title}`,
    p.object && input.field !== 'object' ? `Objeto: ${p.object}` : null,
    p.justification && input.field !== 'justification' ? `Justificativa já escrita: ${p.justification}` : null,
    p.general_objective && input.field !== 'general_objective' ? `Objetivo geral: ${p.general_objective}` : null,
    p.specific_objectives && input.field !== 'specific_objectives' ? `Objetivos específicos: ${p.specific_objectives}` : null,
    p.target_audience && input.field !== 'target_audience' ? `Público-alvo: ${p.target_audience}` : null,
    p.beneficiaries_planned ? `Beneficiários previstos: ${p.beneficiaries_planned}` : null,
    p.execution_location && input.field !== 'execution_location' ? `Local: ${p.execution_location}` : null,
    fundingName ? `Fonte de recurso: ${fundingName}` : null,
    p.granting_partner ? `Concedente/parceiro: ${p.granting_partner}` : null,
    p.start_date || p.end_date ? `Vigência: ${p.start_date ?? '?'} a ${p.end_date ?? '?'}` : null,
    `Valor: ${money(Number(p.approved_value ?? 0))}; contrapartida: ${money(Number(p.counterpart_value ?? 0))}`,
    goals.length ? 'Metas: ' + goals.map((g) => `${g.number}. ${g.description}${g.physical_indicator ? ` (indicador: ${g.physical_indicator})` : ''} — ${g.quantity_planned}${g.unit ? ` ${g.unit}` : ''}`).join('; ') : null,
    items.length ? 'Itens do orçamento: ' + items.map((i) => `${i.item_name} (${i.quantity_planned}${i.unit ? ` ${i.unit}` : ''})`).join('; ') : null,
  ]
    .filter(Boolean)
    .join('\n');

  const institution = await getInstitutionDescription(supabase);
  const prompt = `Você ajuda ${institution} a escrever o plano de trabalho de um projeto para sistemas de parcerias (GovGestão, SIGEF/SC, Transferegov).

Campo a preencher: ${guide}
${input.currentText ? `Texto já escrito pelo usuário (melhore e complete mantendo o sentido):\n${input.currentText}\n` : 'O campo está vazio: escreva uma proposta de texto.'}

DADOS DO PROJETO (única fonte de fatos):
${dados}

REGRAS:
- Português do Brasil, tom formal e objetivo.
- Use APENAS os dados acima. NUNCA invente números, nomes, endereços, datas, quantidades de beneficiários, estatísticas ou resultados.
- Quando faltar informação que o campo exige, deixe o marcador [PREENCHER: o que falta].
- Texto corrido (ou uma linha por objetivo, quando o campo for lista), sem títulos, sem markdown, sem asteriscos.
- Responda somente com o texto do campo.`;

  try {
    const result = await generateContentWithRetry(getGeminiModel(), [{ text: prompt }]);
    const text = result.response.text().replace(/\*\*/g, '').replace(/^#+\s*/gm, '').trim();
    if (!text) return { error: 'A IA não devolveu texto. Tente novamente.' };
    return { text };
  } catch (err) {
    return { error: friendlyAiError(err) };
  }
}

// ---------------------------------------------------------------- capa do projeto impresso
export async function saveCoverFields(projectId: string, keys: string[]): Promise<{ error?: string }> {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };
  if (!z.string().uuid().safeParse(projectId).success) return { error: 'Projeto não identificado.' };
  const { COVER_OPTIONS } = await import('@/lib/utils/capa');
  const valid = new Set<string>(COVER_OPTIONS.map((o) => o.key));
  const clean = keys.filter((k) => valid.has(k));
  const supabase = await createClient();
  const { error } = await supabase.from('projects').update({ cover_fields: clean }).eq('id', projectId);
  if (error) return { error: friendlyError(error) };
  revalidatePath(`/projetos/${projectId}`);
  revalidatePath(`/proposta/${projectId}`);
  return {};
}
