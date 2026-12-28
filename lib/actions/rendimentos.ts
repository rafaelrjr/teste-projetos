'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { currentUserIsStaff } from '@/lib/auth/is-staff';
import { checkStorage } from '@/lib/billing/entitlements';
import { friendlyError } from '@/lib/utils/errors';

const NO_PERMISSION = 'Seu perfil não permite alterar este projeto. Peça ao administrador ou gestor da sua instituição.';
const BUCKET = 'project-documents';
const MAX_FILE_SIZE_MB = 10;
const ALLOWED_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

export type YieldFormState = { error?: string; message?: string };

const schema = z.object({
  project_id: z.string().uuid(),
  kind: z.enum(['rendimento', 'devolucao']),
  origin: z.enum(['rendimento', 'saldo']).default('rendimento'),
  movement_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  amount: z.coerce.number().positive().max(999_999_999),
  description: z.string().max(300).optional(),
});

export async function addYieldEntry(_prev: YieldFormState, formData: FormData): Promise<YieldFormState> {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };

  const parsed = schema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { error: 'Informe a data e um valor maior que zero.' };
  const d = parsed.data;

  const file = formData.get('file') as File | null;
  const hasFile = !!file && file.size > 0;
  if (d.kind === 'devolucao' && !hasFile) return { error: 'Anexe o comprovante da transferência.' };

  const supabase = await createClient();
  let filePath: string | null = null;
  if (hasFile && file) {
    if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) return { error: `Arquivo muito grande. Limite de ${MAX_FILE_SIZE_MB}MB.` };
    if (!ALLOWED_TYPES.includes(file.type)) return { error: 'Tipo de arquivo não permitido. Use PDF, JPG, PNG ou WEBP.' };
    const storageCheck = await checkStorage(file.size);
    if (storageCheck.error) return { error: storageCheck.error };
    filePath = `${d.project_id}/returns/${crypto.randomUUID()}-${file.name.replace(/[^\w.\-]+/g, '_')}`;
    const { error } = await supabase.storage.from(BUCKET).upload(filePath, file, { contentType: file.type, upsert: false });
    if (error) return { error: `Erro ao enviar arquivo: ${friendlyError(error)}` };
  }

  const { error } = await supabase.from('project_yields').insert({
    project_id: d.project_id,
    kind: d.kind,
    origin: d.kind === 'devolucao' ? d.origin : 'rendimento',
    movement_date: d.movement_date,
    amount: d.amount,
    description: d.description?.trim() || null,
    file_path: filePath,
  });
  if (error) {
    if (filePath) await supabase.storage.from(BUCKET).remove([filePath]);
    return { error: `Erro ao salvar: ${friendlyError(error)}` };
  }

  revalidatePath(`/projetos/${d.project_id}`);
  revalidatePath('/dashboard');
  return { message: d.kind === 'devolucao' ? 'Devolução registrada.' : 'Rendimento registrado.' };
}

export async function deleteYieldEntry(id: string, projectId: string): Promise<YieldFormState> {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };
  const supabase = await createClient();
  const { data: removed, error } = await supabase.from('project_yields').delete().eq('id', id).select('file_path');
  if (error) return { error: `Erro ao remover: ${friendlyError(error)}` };
  if (!removed || removed.length === 0) return { error: NO_PERMISSION };
  const path = removed[0].file_path as string | null;
  if (path) await supabase.storage.from(BUCKET).remove([path]);
  revalidatePath(`/projetos/${projectId}`);
  revalidatePath('/dashboard');
  return { message: 'Removido.' };
}
