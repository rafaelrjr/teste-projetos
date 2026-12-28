'use server';

import { friendlyError } from '@/lib/utils/errors';
import { createClient } from '@/lib/supabase/server';
import { currentUserIsStaff } from '@/lib/auth/is-staff';
import { revalidatePath } from 'next/cache';
import type { SupplierDocument } from '@/lib/types/projeto';
import { checkStorage } from '@/lib/billing/entitlements';

const NO_PERMISSION =
  'Seu perfil não permite alterar este projeto. Peça ao administrador ou gestor da sua instituição.';

const BUCKET = 'project-documents'; // mesmo bucket, subpasta /fornecedores

const ALLOWED_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

// Limite propositalmente abaixo do limite de 10MB usado nos outros
// documentos do sistema: a Vercel recusa (erro 413) qualquer envio de
// Server Action acima de ~4.5MB, então cada arquivo enviado aqui (um por
// vez, mesmo em lote) precisa ficar com folga desse teto. Fotos já são
// redimensionadas/comprimidas automaticamente antes de chegar aqui; para
// PDF/Word não tem como comprimir no navegador, por isso o limite vale
// para o arquivo já pronto para envio.
const MAX_FILE_SIZE_MB = 4;

export type SupplierDocumentFormState = {
  error?: string;
  message?: string;
};

export async function uploadSupplierDocument(
  _prevState: SupplierDocumentFormState,
  formData: FormData
): Promise<SupplierDocumentFormState> {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };

  const projectId = formData.get('project_id') as string;
  const budgetItemId = (formData.get('budget_item_id') as string) || null;
  const supplierName = (formData.get('supplier_name') as string)?.trim();
  const supplierDocument = (formData.get('supplier_document') as string)?.trim() || null;
  const docType = formData.get('doc_type') as string;
  const notes = (formData.get('notes') as string) || null;
  const file = formData.get('file') as File | null;
  const expiresAt = (formData.get('expires_at') as string) || '';

  if (!projectId || !docType) {
    return { error: 'Dados obrigatórios ausentes.' };
  }
  if (!supplierName) {
    return { error: 'Informe o nome do fornecedor.' };
  }
  if (!file || file.size === 0) {
    return { error: 'Selecione um arquivo.' };
  }
  if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
    return { error: `Arquivo muito grande. Limite de ${MAX_FILE_SIZE_MB}MB por arquivo.` };
  }
  if (!ALLOWED_TYPES.includes(file.type)) {
    return { error: 'Tipo de arquivo não permitido. Use PDF, imagem (JPG/PNG/WEBP) ou Word.' };
  }

  if (expiresAt && !/^\d{4}-\d{2}-\d{2}$/.test(expiresAt)) return { error: 'Data de validade inválida.' };

  const storageCheck = await checkStorage(file.size);
  if (storageCheck.error) return { error: storageCheck.error };

  const supabase = await createClient();

  const uniqueId = crypto.randomUUID();
  const safeFileName = file.name.replace(/[^\w.\-]+/g, '_');
  const filePath = `${projectId}/fornecedores/${uniqueId}-${safeFileName}`;

  const { error: uploadError } = await supabase.storage.from(BUCKET).upload(filePath, file, {
    contentType: file.type,
    upsert: false,
  });

  if (uploadError) {
    return { error: `Erro ao enviar o arquivo: ${friendlyError(uploadError)}` };
  }

  const { error: dbError } = await supabase.from('supplier_documents').insert({
    project_id: projectId,
    budget_item_id: budgetItemId,
    supplier_name: supplierName,
    supplier_document: supplierDocument,
    doc_type: docType,
    file_name: file.name,
    file_path: filePath,
    notes,
    ...(expiresAt ? { expires_at: expiresAt } : {}),
  });

  if (dbError) {
    await supabase.storage.from(BUCKET).remove([filePath]);
    return { error: `Erro ao registrar o documento: ${friendlyError(dbError)}` };
  }

  revalidatePath(`/projetos/${projectId}`);
  return { message: 'Documento anexado com sucesso.' };
}

export async function setSupplierDocumentExpiry(documentId: string, expiresAt: string, projectId: string) {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };
  if (expiresAt && !/^\d{4}-\d{2}-\d{2}$/.test(expiresAt)) return { error: 'Data de validade inválida.' };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('supplier_documents')
    .update({ expires_at: expiresAt || null })
    .eq('id', documentId)
    .select('id');
  if (error) return { error: `Erro ao salvar a validade: ${friendlyError(error)}` };
  if (!data || data.length === 0) return { error: NO_PERMISSION };

  revalidatePath(`/projetos/${projectId}`);
  revalidatePath('/dashboard');
  return { message: 'Validade salva.' };
}

export async function getSupplierDocumentDownloadUrl(filePath: string): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(filePath, 60 * 5);
  if (error) return null;
  return data.signedUrl;
}

export async function deleteSupplierDocument(documentId: string, _filePath: string, projectId: string) {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };

  const supabase = await createClient();

  // Primeiro o registro, depois o arquivo: se o banco recusar, nada se perde.
  const { data: removed, error: dbError } = await supabase.from('supplier_documents').delete().eq('id', documentId).select('id, file_path');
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

export type { SupplierDocument };
