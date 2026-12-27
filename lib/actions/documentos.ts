'use server';

import { friendlyError } from '@/lib/utils/errors';
import { createClient } from '@/lib/supabase/server';
import { currentUserIsStaff } from '@/lib/auth/is-staff';
import { revalidatePath } from 'next/cache';
import { checkStorage } from '@/lib/billing/entitlements';

const NO_PERMISSION =
  'Seu perfil não permite alterar este projeto. Peça ao administrador ou gestor da sua instituição.';

const BUCKET = 'project-documents';

const ALLOWED_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

const MAX_FILE_SIZE_MB = 10;

export type UploadDocumentState = {
  error?: string;
  message?: string;
};

export async function uploadProjectDocument(
  _prevState: UploadDocumentState,
  formData: FormData
): Promise<UploadDocumentState> {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };

  const projectId = formData.get('project_id') as string;
  const docType = formData.get('doc_type') as string;
  const notes = (formData.get('notes') as string) || null;
  const file = formData.get('file') as File | null;

  if (!projectId || !docType) {
    return { error: 'Dados obrigatórios ausentes.' };
  }

  if (!file || file.size === 0) {
    return { error: 'Selecione um arquivo.' };
  }

  if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
    return { error: `Arquivo muito grande. Limite de ${MAX_FILE_SIZE_MB}MB.` };
  }

  if (!ALLOWED_TYPES.includes(file.type)) {
    return { error: 'Tipo de arquivo não permitido. Use PDF, imagem (JPG/PNG/WEBP) ou Word.' };
  }

  const storageCheck = await checkStorage(file.size);
  if (storageCheck.error) return { error: storageCheck.error };

  const supabase = await createClient();

  // Caminho único dentro do bucket: {project_id}/{uuid}-{nome original}
  const uniqueId = crypto.randomUUID();
  const safeFileName = file.name.replace(/[^\w.\-]+/g, '_');
  const filePath = `${projectId}/${uniqueId}-${safeFileName}`;

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(filePath, file, {
      contentType: file.type,
      upsert: false,
    });

  if (uploadError) {
    return { error: `Erro ao enviar o arquivo: ${friendlyError(uploadError)}` };
  }

  const { error: dbError } = await supabase.from('project_documents').insert({
    project_id: projectId,
    doc_type: docType,
    file_name: file.name,
    file_path: filePath,
    notes,
  });

  if (dbError) {
    // Arquivo já subiu mas o registro falhou — remove o arquivo órfão do storage
    await supabase.storage.from(BUCKET).remove([filePath]);
    return { error: `Erro ao registrar o documento: ${friendlyError(dbError)}` };
  }

  revalidatePath(`/projetos/${projectId}`);
  return { message: 'Documento anexado com sucesso.' };
}

export async function getDocumentDownloadUrl(filePath: string): Promise<string | null> {
  const supabase = await createClient();
  // URL assinada válida por 5 minutos — gerada sob demanda, nunca armazenada
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(filePath, 60 * 5);

  if (error) return null;
  return data.signedUrl;
}

export async function deleteProjectDocument(documentId: string, _filePath: string, projectId: string) {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };

  const supabase = await createClient();

  // Primeiro o registro, depois o arquivo: se o banco recusar, nada se perde.
  const { data: removed, error: dbError } = await supabase.from('project_documents').delete().eq('id', documentId).select('id, file_path');
  if (dbError) return { error: `Erro ao remover registro: ${friendlyError(dbError)}` };
  if (!removed || removed.length === 0) return { error: NO_PERMISSION };

  const storedPath = removed[0].file_path as string | null;
  if (storedPath) {
    const { error: storageError } = await supabase.storage.from(BUCKET).remove([storedPath]);
    if (storageError) console.error('[excluir] arquivo não removido', storedPath, storageError.message);
  }

  revalidatePath(`/projetos/${projectId}`);
  return { message: 'Documento removido.' };
}
