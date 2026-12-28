'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { currentUserIsStaff } from '@/lib/auth/is-staff';
import { checkStorage } from '@/lib/billing/entitlements';
import { friendlyError } from '@/lib/utils/errors';

const NO_PERMISSION = 'Seu perfil não permite alterar este projeto. Peça ao administrador ou gestor da sua instituição.';
const BUCKET = 'project-documents';
const MAX_MB = 10;
const TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

export type SigefState = { error?: string; message?: string };

const id = z.string().uuid();
const stage = z.enum(['parcial', 'final']);
const itemNo = z.coerce.number().int().min(1).max(99);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal(''));

function done(projectId: string, message: string): SigefState {
  revalidatePath(`/prestacao-de-contas/${projectId}`);
  return { message };
}

export async function saveFiling(_prev: SigefState, formData: FormData): Promise<SigefState> {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };
  const p = z
    .object({ project_id: id, stage, period_start: date, period_end: date, object_report: z.string().max(20000) })
    .safeParse(Object.fromEntries(formData.entries()));
  if (!p.success) return { error: 'Confira as datas e o tamanho do texto.' };
  const d = p.data;
  if (d.period_start && d.period_end && d.period_end < d.period_start) return { error: 'O fim do período é antes do início.' };
  const supabase = await createClient();
  const { error } = await supabase.from('project_filings').upsert(
    { project_id: d.project_id, stage: d.stage, period_start: d.period_start || null, period_end: d.period_end || null, object_report: d.object_report.trim() || null },
    { onConflict: 'project_id,stage' },
  );
  if (error) return { error: friendlyError(error) };
  return done(d.project_id, 'Salvo.');
}

export async function saveAnswer(projectId: string, stageName: string, no: number, answer: string): Promise<SigefState> {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };
  const p = z.object({ project_id: id, stage, item_no: itemNo, answer: z.enum(['na', 'sim', 'nao']).nullable() })
    .safeParse({ project_id: projectId, stage: stageName, item_no: no, answer: answer || null });
  if (!p.success) return { error: 'Resposta inválida.' };
  const supabase = await createClient();
  const { error } = await supabase.from('project_filing_items').upsert(p.data, { onConflict: 'project_id,stage,item_no' });
  if (error) return { error: friendlyError(error) };
  return done(projectId, 'Salvo.');
}

export async function uploadFilingFile(formData: FormData): Promise<SigefState> {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };
  const p = z.object({ project_id: id, stage, item_no: itemNo }).safeParse(Object.fromEntries(formData.entries()));
  const file = formData.get('file') as File | null;
  if (!p.success || !file || file.size === 0) return { error: 'Selecione o arquivo.' };
  if (file.size > MAX_MB * 1024 * 1024) return { error: `Arquivo muito grande. Limite de ${MAX_MB}MB.` };
  if (!TYPES.includes(file.type)) return { error: 'Use PDF, JPG, PNG ou WEBP.' };
  const storage = await checkStorage(file.size);
  if (storage.error) return { error: storage.error };

  const supabase = await createClient();
  const path = `${p.data.project_id}/filings/${crypto.randomUUID()}-${file.name.replace(/[^\w.\-]+/g, '_')}`;
  const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
  if (uploadError) return { error: friendlyError(uploadError) };
  const { error } = await supabase.from('project_filing_files').insert({ ...p.data, file_path: path, file_name: file.name.slice(0, 200) });
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]);
    return { error: friendlyError(error) };
  }
  return done(p.data.project_id, 'Arquivo anexado.');
}

export async function deleteFilingFile(fileId: string, projectId: string): Promise<SigefState> {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };
  const supabase = await createClient();
  const { data, error } = await supabase.from('project_filing_files').delete().eq('id', fileId).select('file_path');
  if (error) return { error: friendlyError(error) };
  if (!data?.length) return { error: NO_PERMISSION };
  await supabase.storage.from(BUCKET).remove([data[0].file_path as string]);
  return done(projectId, 'Removido.');
}

const text = z.string().max(300).optional().transform((v) => v?.trim() || null);
const assetSchema = z.object({
  project_id: id,
  asset_id: id.or(z.literal('')).optional(),
  name: z.string().trim().min(1).max(300),
  quantity: z.coerce.number().positive(),
  unit: text, destination: text, proof: text, place_name: text, cep: text, address: text,
  address_number: text, complement: text, district: text, city: text, uf: text,
});

export async function saveAsset(_prev: SigefState, formData: FormData): Promise<SigefState> {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };
  const p = assetSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!p.success) return { error: 'Informe o nome do bem e a quantidade.' };
  const { asset_id, ...row } = p.data;
  const supabase = await createClient();
  const q = asset_id
    ? supabase.from('project_assets').update(row).eq('id', asset_id).select('id')
    : supabase.from('project_assets').insert(row).select('id');
  const { data, error } = await q;
  if (error) return { error: friendlyError(error) };
  if (!data?.length) return { error: NO_PERMISSION };
  return done(row.project_id, 'Bem salvo.');
}

export async function deleteAsset(assetId: string, projectId: string): Promise<SigefState> {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };
  const supabase = await createClient();
  const { data, error } = await supabase.from('project_assets').delete().eq('id', assetId).select('id');
  if (error) return { error: friendlyError(error) };
  if (!data?.length) return { error: NO_PERMISSION };
  return done(projectId, 'Removido.');
}

// Cria um bem para cada item permanente já comprado que ainda não está na lista.
export async function importAssets(projectId: string): Promise<SigefState> {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };
  if (!id.safeParse(projectId).success) return { error: 'Projeto inválido.' };
  const supabase = await createClient();
  const [{ data: items }, { data: assets, error: assetsError }] = await Promise.all([
    supabase.from('budget_items').select('id, item_name, unit, quantity_executed').eq('project_id', projectId).eq('category', 'permanente').gt('quantity_executed', 0),
    supabase.from('project_assets').select('budget_item_id').eq('project_id', projectId),
  ]);
  if (assetsError) return { error: friendlyError(assetsError) };
  const have = new Set((assets ?? []).map((a) => a.budget_item_id));
  const rows = (items ?? [])
    .filter((i) => !have.has(i.id))
    .map((i) => ({ project_id: projectId, budget_item_id: i.id, name: i.item_name, unit: i.unit, quantity: i.quantity_executed }));
  if (!rows.length) return { message: 'Nada novo: não há item permanente comprado fora da lista.' };
  const { error } = await supabase.from('project_assets').insert(rows);
  if (error) return { error: friendlyError(error) };
  return done(projectId, `${rows.length} bem(ns) trazido(s) do orçamento. Complete o local e a destinação.`);
}
