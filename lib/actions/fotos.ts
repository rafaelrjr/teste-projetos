'use server';

import { friendlyError } from '@/lib/utils/errors';
import { createClient } from '@/lib/supabase/server';
import { currentUserIsStaff } from '@/lib/auth/is-staff';
import { revalidatePath } from 'next/cache';
import type { ProjectPhoto, ProjectPhotoWithUrl } from '@/lib/types/projeto';
import { checkStorage } from '@/lib/billing/entitlements';

const NO_PERMISSION =
  'Seu perfil não permite alterar este projeto. Peça ao administrador ou gestor da sua instituição.';

const BUCKET = 'project-documents'; // mesmo bucket, subpasta /photos
const MAX_FILE_SIZE_MB = 10;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export type PhotoFormState = {
  error?: string;
  message?: string;
};

export async function uploadProjectPhoto(
  _prevState: PhotoFormState,
  formData: FormData
): Promise<PhotoFormState> {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };

  const projectId = formData.get('project_id') as string;
  const caption = (formData.get('caption') as string) || null;
  const context = (formData.get('context') as string) || 'sem_contexto';
  const file = formData.get('file') as File | null;
  const takenRaw = (formData.get('taken_at') as string) || '';
  const takenAt = /^\d{4}-\d{2}-\d{2}$/.test(takenRaw) ? takenRaw : null;
  const stamped = formData.get('stamped') === '1';

  let budgetItemIds: string[] = [];
  const itemsRaw = formData.get('budget_item_ids_json') as string | null;
  if (itemsRaw) {
    try {
      budgetItemIds = JSON.parse(itemsRaw);
    } catch {
      return { error: 'Erro ao ler os itens selecionados. Tente novamente.' };
    }
  }

  if (!projectId) return { error: 'Projeto não identificado.' };
  if (!file || file.size === 0) return { error: 'Selecione uma foto.' };
  if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
    return { error: `Foto muito grande. Limite de ${MAX_FILE_SIZE_MB}MB.` };
  }
  if (!ALLOWED_TYPES.includes(file.type)) {
    return { error: 'Formato não permitido. Use JPG, PNG ou WEBP.' };
  }

  const storageCheck = await checkStorage(file.size);
  if (storageCheck.error) return { error: storageCheck.error };

  const supabase = await createClient();

  const uniqueId = crypto.randomUUID();
  const safeFileName = file.name.replace(/[^\w.\-]+/g, '_');
  const filePath = `${projectId}/photos/${uniqueId}-${safeFileName}`;

  const { error: uploadError } = await supabase.storage.from(BUCKET).upload(filePath, file, {
    contentType: file.type,
    upsert: false,
  });

  if (uploadError) return { error: `Erro ao enviar foto: ${friendlyError(uploadError)}` };

  // Envia o arquivo UMA vez, e cria UMA linha só no banco — mesmo que a
  // foto se refira a vários itens (ex: uma foto mostrando várias camas
  // juntas), a lista de itens fica guardada como anotação na mesma
  // linha, em vez de duplicar o registro da foto por item.
  const { error: dbError } = await supabase.from('project_photos').insert({
    project_id: projectId,
    budget_item_ids: budgetItemIds,
    file_path: filePath,
    caption,
    context,
    taken_at: takenAt,
    stamped,
  });

  if (dbError) {
    await supabase.storage.from(BUCKET).remove([filePath]);
    return { error: `Erro ao registrar foto: ${friendlyError(dbError)}` };
  }

  revalidatePath(`/projetos/${projectId}`);
  return { message: 'Foto anexada.' };
}

export async function updatePhotoRelatedItems(photoId: string, projectId: string, budgetItemIds: string[]) {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };

  const supabase = await createClient();
  const { data: updated, error } = await supabase
    .from('project_photos')
    .update({ budget_item_ids: budgetItemIds })
    .eq('id', photoId)
    .select('id');

  if (error) return { error: `Erro ao atualizar itens relacionados: ${friendlyError(error)}` };
  if (!updated || updated.length === 0) return { error: NO_PERMISSION };

  revalidatePath(`/projetos/${projectId}`);
  return { message: 'Itens relacionados atualizados.' };
}

// Enquadramento da miniatura no relatório fotográfico (posição e zoom).
export async function updatePhotoFrame(photoId: string, x: number, y: number, zoom: number) {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };
  const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, Number.isFinite(v) ? v : min));
  const supabase = await createClient();
  const { data: updated, error } = await supabase
    .from('project_photos')
    .update({ frame_x: clamp(x, 0, 100), frame_y: clamp(y, 0, 100), frame_zoom: clamp(zoom, 1, 4) })
    .eq('id', photoId)
    .select('id');
  if (error) return { error: `Erro ao salvar o enquadramento: ${friendlyError(error)}` };
  if (!updated || updated.length === 0) return { error: NO_PERMISSION };
  return { message: 'Enquadramento salvo.' };
}

// Notas fiscais dos itens ligados à foto, para avisar antes de excluir.
export async function getPhotoInvoiceNames(photoId: string): Promise<string[]> {
  const supabase = await createClient();
  const { data: photo } = await supabase.from('project_photos').select('budget_item_ids').eq('id', photoId).maybeSingle();
  const ids = (photo?.budget_item_ids ?? []) as string[];
  if (ids.length === 0) return [];
  const { data: links } = await supabase.from('invoice_items').select('invoices(supplier_name, invoice_number)').in('budget_item_id', ids);
  const names = (links ?? []).map((l) => {
    const nf = l.invoices as unknown as { supplier_name: string; invoice_number: string | null } | null;
    return nf ? `• ${nf.supplier_name}${nf.invoice_number ? ` (NF ${nf.invoice_number})` : ''}` : '• nota fiscal';
  });
  return [...new Set(names)];
}

export async function deleteProjectPhoto(photoId: string, _filePath: string, projectId: string) {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };

  const supabase = await createClient();

  // Primeiro o registro, depois o arquivo: se o banco recusar, nada se perde.
  const { data: removed, error: dbError } = await supabase.from('project_photos').delete().eq('id', photoId).select('id, file_path');
  if (dbError) return { error: `Erro ao remover registro: ${friendlyError(dbError)}` };
  if (!removed || removed.length === 0) return { error: NO_PERMISSION };

  const storedPath = removed[0].file_path as string | null;
  if (storedPath) {
    const { error: storageError } = await supabase.storage.from(BUCKET).remove([storedPath]);
    if (storageError) console.error('[excluir] arquivo não removido', storedPath, storageError.message);
  }

  revalidatePath(`/projetos/${projectId}`);
  return { message: 'Foto removida.' };
}

// Resolve URLs assinadas (válidas por 10 min) para uma lista de fotos —
// chamado no server component da página, antes de renderizar a galeria,
// já que o bucket é privado e não tem URL pública direta.
export async function resolvePhotoUrls(photos: ProjectPhoto[]): Promise<ProjectPhotoWithUrl[]> {
  if (photos.length === 0) return [];

  const supabase = await createClient();
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(
      photos.map((p) => p.file_path),
      60 * 10
    );

  if (error || !data) {
    return photos.map((p) => ({ ...p, url: null }));
  }

  return photos.map((p, i) => ({ ...p, url: data[i]?.signedUrl ?? null }));
}

// ---------------------------------------------------------------------
// Download de várias fotos de uma vez
// ---------------------------------------------------------------------
export type PhotoDownloadEntry = { id: string; url: string; fileName: string };

const CONTEXT_FILE_LABEL: Record<string, string> = {
  antes: 'antes',
  durante: 'durante',
  depois: 'depois',
};

// Gera links novos (válidos por 5 minutos) só para as fotos marcadas, na
// hora do download — não reaproveita os links da galeria, que expiram em
// 10 minutos depois que a página abre e deixariam o download falhar se a
// pessoa demorasse para marcar as fotos. Os caminhos dos arquivos são
// buscados no banco a partir dos IDs (nunca vêm prontos do navegador),
// e só de fotos do projeto informado.
export async function getPhotoDownloadUrls(
  projectId: string,
  photoIds: string[]
): Promise<{ error: string } | { entries: PhotoDownloadEntry[] }> {
  if (!projectId || photoIds.length === 0) return { error: 'Selecione ao menos uma foto.' };
  if (photoIds.length > 200) return { error: 'Selecione no máximo 200 fotos por vez.' };

  const supabase = await createClient();

  const { data: photos, error } = await supabase
    .from('project_photos')
    .select('id, file_path, context, uploaded_at')
    .eq('project_id', projectId)
    .in('id', photoIds)
    .order('uploaded_at', { ascending: true });

  if (error) return { error: `Erro ao buscar as fotos: ${friendlyError(error)}` };
  if (!photos || photos.length === 0) return { error: 'Nenhuma das fotos selecionadas foi encontrada.' };

  const { data: signed, error: signError } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(
      photos.map((p) => p.file_path as string),
      60 * 5
    );

  if (signError || !signed) return { error: 'Não foi possível gerar os links de download. Tente novamente.' };

  const entries: PhotoDownloadEntry[] = [];
  photos.forEach((photo, i) => {
    const url = signed[i]?.signedUrl;
    if (!url) return;

    // Nome original = nome do arquivo sem o código único que o sistema
    // coloca na frente ao salvar. O número na frente mantém a ordem e
    // evita nomes repetidos dentro do .zip.
    const originalName = (photo.file_path as string).split('/').pop()!.replace(/^[0-9a-f-]{36}-/, '');
    const contextLabel = CONTEXT_FILE_LABEL[photo.context as string];
    const number = String(entries.length + 1).padStart(2, '0');
    const fileName = `${number}_${contextLabel ? `${contextLabel}_` : ''}${originalName}`;

    entries.push({ id: photo.id as string, url, fileName });
  });

  if (entries.length === 0) return { error: 'Não foi possível gerar os links de download. Tente novamente.' };
  return { entries };
}
