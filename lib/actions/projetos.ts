'use server';

import { friendlyError } from '@/lib/utils/errors';
import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requiredAmount } from '@/lib/utils/required-amount';
import { z } from 'zod';
import { checkLimit, requireFeature } from '@/lib/billing/entitlements';

const projectBaseSchema = z.object({
  code: z.string().min(1, 'Código é obrigatório'),
  title: z.string().min(1, 'Título é obrigatório').max(300),
  object: z.string().max(5000).optional(),
  funding_source_id: z.string().uuid().optional().or(z.literal('')),
  status_id: z.string().uuid().optional().or(z.literal('')),
  granting_partner: z.string().optional(),
  parliamentary_amendment_number: z.string().optional(),
  edital_number: z.string().optional(),
  term_number: z.string().optional(),
  term_type: z.string().optional(),
  tr_number: z.string().optional(),
  signature_date: z.string().optional(),
  start_date: z.string().optional(),
  end_date: z.string().optional(),
  approved_value: requiredAmount(),
  counterpart_value: z.coerce.number().min(0).max(9_999_999_999).default(0),
  year: z.coerce.number().int().min(2000, 'Ano inválido').max(2100, 'Ano inválido'),
  notes: z.string().max(5000).optional(),
  justification: z.string().max(8000).optional(),
  general_objective: z.string().max(8000).optional(),
  target_audience: z.string().max(8000).optional(),
});

// Regras entre campos: a vigência não pode terminar antes de começar.
const projectSchema = projectBaseSchema.superRefine((d, ctx) => {
  if (d.start_date && d.end_date && d.end_date < d.start_date) {
    ctx.addIssue({ code: 'custom', path: ['end_date'], message: 'A data final não pode ser anterior à inicial.' });
  }
});

// Campos opcionais chegam como string vazia do formulário — colunas do
// tipo date/uuid no Postgres rejeitam '' (só aceitam valor válido ou
// null), então convertemos aqui antes de qualquer insert/update.
function sanitizeForDb(data: z.infer<typeof projectSchema>) {
  const sanitized: Record<string, unknown> = { ...data };
  for (const key of [
    'funding_source_id',
    'status_id',
    'term_type',
    'signature_date',
    'start_date',
    'end_date',
    'object',
    'granting_partner',
    'parliamentary_amendment_number',
    'edital_number',
    'term_number',
    'tr_number',
    'notes',
    'justification',
    'general_objective',
    'target_audience',
  ]) {
    if (sanitized[key] === '') sanitized[key] = null;
  }
  return sanitized;
}

// Campos extras da instituição: chegam como cf__<chave> no formulário.
function collectCustomValues(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of formData.entries()) {
    if (!k.startsWith('cf__') || typeof v !== 'string') continue;
    const key = k.slice(4);
    if (!/^[a-z0-9_]{1,48}$/.test(key)) continue;
    const val = v.trim().slice(0, 500);
    if (val) out[key] = val;
  }
  return out;
}

export type ProjectFormState = {
  errors?: Record<string, string[]>;
  message?: string;
  projectId?: string; // preenchido quando o projeto é criado, para abrir a página dele
};

export async function createProject(
  _prevState: ProjectFormState,
  formData: FormData
): Promise<ProjectFormState> {
  const raw = Object.fromEntries(formData.entries());
  const parsed = projectSchema.safeParse(raw);

  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: me } = user
    ? await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
    : { data: null };
  if (me?.role !== 'admin' && me?.role !== 'gestor') {
    return { message: 'Seu perfil não permite cadastrar projetos. Peça ao administrador ou gestor da sua instituição.' };
  }

  const limit = await checkLimit('active_projects');
  if (limit.error) return { message: limit.error };
  const allowExtras = !(await requireFeature('custom_fields')).error;

  const { data: created, error } = await supabase
    .from('projects')
    .insert({
      ...sanitizeForDb(parsed.data),
      ...(allowExtras ? { custom_values: collectCustomValues(formData) } : {}),
      created_by: user?.id ?? null,
    })
    .select('id')
    .single();

  if (error || !created) {
    const duplicate = error?.code === '23505';
    return {
      message: duplicate
        ? 'Erro ao criar projeto: já existe um projeto com esse código interno. Escolha outro código.'
        : `Erro ao criar projeto: ${friendlyError(error)}`,
    };
  }

  revalidatePath('/projetos');
  revalidatePath('/dashboard');
  return { message: 'Projeto criado com sucesso.', projectId: created.id };
}

export async function updateProject(
  _prevState: ProjectFormState,
  formData: FormData
): Promise<ProjectFormState> {
  const projectId = formData.get('project_id') as string;
  const raw = Object.fromEntries(formData.entries());
  const parsed = projectSchema.safeParse(raw);

  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  const supabase = await createClient();
  const { data: updated, error } = await supabase
    .from('projects')
    .update({
      ...sanitizeForDb(parsed.data),
      ...(!(await requireFeature('custom_fields')).error ? { custom_values: collectCustomValues(formData) } : {}),
    })
    .eq('id', projectId)
    .select('id');

  if (error) {
    return { message: 'Erro ao atualizar o projeto. Confira os campos e tente novamente.' };
  }
  if (!updated || updated.length === 0) {
    return { message: 'Erro: seu perfil não permite editar projetos. Peça ao administrador ou gestor.' };
  }

  revalidatePath(`/projetos/${projectId}`);
  redirect(`/projetos/${projectId}`);
}

export async function getProjects(filters?: { year?: number; statusId?: string }) {
  const supabase = await createClient();

  let query = supabase
    .from('projects')
    .select('*, funding_sources(*), project_statuses(*)')
    .order('created_at', { ascending: false });

  if (filters?.year) query = query.eq('year', filters.year);
  if (filters?.statusId) query = query.eq('status_id', filters.statusId);

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data;
}

export async function getProjectById(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('projects')
    .select(
      '*, funding_sources(*), project_statuses(*), budget_items(*), project_documents(*), project_requirements(*), invoices(*, invoice_items(*)), project_photos(*), bank_statements(*), supplier_documents(*), project_goals(*), project_disbursements(*)'
    )
    .eq('id', id)
    .single();

  if (error) throw new Error(error.message);
  return data;
}

export async function getLookups() {
  const supabase = await createClient();
  const [{ data: fundingSources }, { data: statuses }] = await Promise.all([
    supabase.from('funding_sources').select('*').order('name'),
    supabase.from('project_statuses').select('*').order('sort_order'),
  ]);
  return { fundingSources: fundingSources ?? [], statuses: statuses ?? [] };
}

const BUCKET = 'project-documents';

// Lista (recursivamente, até 2 níveis — cobre /invoices, /photos,
// /statements, /payment-proofs) todos os arquivos dentro da "pasta" do
// projeto no Storage, para poder apagá-los junto com o projeto.
async function listAllFilesUnderPrefix(
  supabase: Awaited<ReturnType<typeof createClient>>,
  prefix: string
): Promise<string[]> {
  const { data: entries } = await supabase.storage.from(BUCKET).list(prefix, { limit: 1000 });
  if (!entries) return [];

  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = `${prefix}/${entry.name}`;
    if (entry.id) {
      // é um arquivo de verdade
      files.push(fullPath);
    } else {
      // é uma "subpasta" — lista um nível a mais
      const { data: subEntries } = await supabase.storage.from(BUCKET).list(fullPath, { limit: 1000 });
      for (const sub of subEntries ?? []) {
        if (sub.id) files.push(`${fullPath}/${sub.name}`);
      }
    }
  }
  return files;
}

export async function deleteProject(projectId: string): Promise<{ error?: string; message?: string }> {
  if (!z.string().uuid().safeParse(projectId).success) {
    return { error: 'Projeto inválido.' };
  }
  const supabase = await createClient();

  // Primeiro apaga o registro (documentos, itens, notas, fotos etc. saem em
  // cascata). Só depois remove os ARQUIVOS do Storage: se o banco recusar
  // (por exemplo, falta de permissão), nada fica apontando para arquivo apagado.
  const filePaths = await listAllFilesUnderPrefix(supabase, projectId);

  const { data: removed, error } = await supabase.from('projects').delete().eq('id', projectId).select('id');
  if (error) {
    return { error: 'Não foi possível excluir o projeto. Tente novamente.' };
  }
  if (!removed || removed.length === 0) {
    return { error: 'Você não tem permissão para excluir este projeto.' };
  }

  for (let i = 0; i < filePaths.length; i += 100) {
    await supabase.storage.from(BUCKET).remove(filePaths.slice(i, i + 100));
  }

  revalidatePath('/projetos');
  revalidatePath('/dashboard');
  return { message: 'Projeto excluído.' };
}

// Atualiza o próximo número de patrimônio a sugerir na tela de etiquetas
// deste projeto — chamado depois de imprimir (a menos que a pessoa
// desligue o avanço automático, ex: ao reimprimir uma etiqueta específica).
export async function advancePatrimonyNumber(projectId: string, newNext: number) {
  const supabase = await createClient();

  // Nunca deixa o número voltar pra trás por engano (ex: duas abas abertas) —
  // só avança se o novo valor for maior que o que já está salvo.
  const { data: current } = await supabase.from('projects').select('next_patrimony_number').eq('id', projectId).single();
  if (current && newNext <= current.next_patrimony_number) {
    return { message: 'Número já estava atualizado.' };
  }

  const { error } = await supabase.from('projects').update({ next_patrimony_number: newNext }).eq('id', projectId);
  if (error) return { error: `Erro ao salvar numeração: ${friendlyError(error)}` };

  return { message: 'Numeração atualizada.' };
}
