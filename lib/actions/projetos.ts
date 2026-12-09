'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';

const projectSchema = z.object({
  code: z.string().min(1, 'Código é obrigatório'),
  title: z.string().min(1, 'Título é obrigatório'),
  object: z.string().optional(),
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
  approved_value: z.coerce.number().min(0),
  counterpart_value: z.coerce.number().min(0).default(0),
  year: z.coerce.number().int(),
  notes: z.string().optional(),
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
  ]) {
    if (sanitized[key] === '') sanitized[key] = null;
  }
  return sanitized;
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

  const { data: created, error } = await supabase
    .from('projects')
    .insert({
      ...sanitizeForDb(parsed.data),
      created_by: user?.id ?? null,
    })
    .select('id')
    .single();

  if (error || !created) {
    const duplicate = error?.code === '23505';
    return {
      message: duplicate
        ? 'Erro ao criar projeto: já existe um projeto com esse código interno. Escolha outro código.'
        : `Erro ao criar projeto: ${error?.message ?? 'desconhecido'}`,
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
  const { error } = await supabase
    .from('projects')
    .update(sanitizeForDb(parsed.data))
    .eq('id', projectId);

  if (error) {
    return { message: `Erro ao atualizar projeto: ${error.message}` };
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
      '*, funding_sources(*), project_statuses(*), budget_items(*), project_documents(*), project_requirements(*), invoices(*, invoice_items(*)), project_photos(*), bank_statements(*), supplier_documents(*)'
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
  const { data: entries } = await supabase.storage.from(BUCKET).list(prefix);
  if (!entries) return [];

  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = `${prefix}/${entry.name}`;
    if (entry.id) {
      // é um arquivo de verdade
      files.push(fullPath);
    } else {
      // é uma "subpasta" — lista um nível a mais
      const { data: subEntries } = await supabase.storage.from(BUCKET).list(fullPath);
      for (const sub of subEntries ?? []) {
        if (sub.id) files.push(`${fullPath}/${sub.name}`);
      }
    }
  }
  return files;
}

export async function deleteProject(projectId: string): Promise<{ error?: string; message?: string }> {
  const supabase = await createClient();

  // Apaga os arquivos anexados ao projeto no Storage primeiro — o registro
  // do projeto no banco será removido em cascata (documentos, itens,
  // notas fiscais, fotos, contas bancárias etc.), mas os ARQUIVOS em si
  // (que ficam no Storage, não no banco) precisam ser apagados à parte.
  const filePaths = await listAllFilesUnderPrefix(supabase, projectId);
  if (filePaths.length > 0) {
    await supabase.storage.from(BUCKET).remove(filePaths);
  }

  const { error } = await supabase.from('projects').delete().eq('id', projectId);
  if (error) {
    return { error: `Erro ao excluir projeto: ${error.message}` };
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
  if (error) return { error: `Erro ao salvar numeração: ${error.message}` };

  return { message: 'Numeração atualizada.' };
}
