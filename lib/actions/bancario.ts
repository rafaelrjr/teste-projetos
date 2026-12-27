'use server';

import { friendlyError } from '@/lib/utils/errors';
import { createClient } from '@/lib/supabase/server';
import { currentUserIsStaff } from '@/lib/auth/is-staff';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { checkStorage } from '@/lib/billing/entitlements';

const NO_PERMISSION =
  'Seu perfil não permite alterar este projeto. Peça ao administrador ou gestor da sua instituição.';

const BUCKET = 'project-documents'; // mesmo bucket, subpasta /statements
const MAX_FILE_SIZE_MB = 10;
const ALLOWED_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

export type BankFormState = {
  errors?: Record<string, string[]>;
  error?: string;
  message?: string;
};

const statementSchema = z.object({
  project_id: z.string().uuid(),
  account_type: z.enum(['corrente', 'investimento']),
  bank_name: z.string().optional(),
  agency: z.string().optional(),
  account_number: z.string().optional(),
  period_start: z.string().optional(),
  period_end: z.string().optional(),
});

// Anexa um extrato indicando direto se é conta corrente ou investimento —
// sem precisar cadastrar uma "conta bancária" à parte primeiro.
//
// Arquivo e período são OPCIONAIS: dá pra usar isso só para registrar os
// dados do banco (Banco/Agência/Conta) sem ter o extrato em mãos ainda,
// e anexar o arquivo depois (editando o registro). Mas se um dos dois
// (arquivo ou período) for informado, o outro passa a ser obrigatório —
// não faz sentido um extrato com arquivo mas sem período, ou vice-versa.
export async function uploadBankStatement(
  _prevState: BankFormState,
  formData: FormData
): Promise<BankFormState> {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };

  const raw = Object.fromEntries(formData.entries());
  const parsed = statementSchema.safeParse(raw);
  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  const file = formData.get('file') as File | null;
  const hasFile = Boolean(file && file.size > 0);
  const hasPeriod = Boolean(parsed.data.period_start && parsed.data.period_end);

  if (hasFile && !hasPeriod) {
    return { error: 'Informe o período (início e fim) do extrato anexado.' };
  }
  if (hasPeriod && !hasFile) {
    return { error: 'Selecione o arquivo do extrato para o período informado.' };
  }

  const supabase = await createClient();
  let filePath: string | null = null;

  if (hasFile && file) {
    if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
      return { error: `Arquivo muito grande. Limite de ${MAX_FILE_SIZE_MB}MB.` };
    }
    if (!ALLOWED_TYPES.includes(file.type)) {
      return { error: 'Tipo de arquivo não permitido. Use PDF, JPG, PNG ou WEBP.' };
    }

    const storageCheck = await checkStorage(file.size);
    if (storageCheck.error) return { error: storageCheck.error };

    const uniqueId = crypto.randomUUID();
    const safeFileName = file.name.replace(/[^\w.\-]+/g, '_');
    filePath = `${parsed.data.project_id}/statements/${uniqueId}-${safeFileName}`;

    const { error: uploadError } = await supabase.storage.from(BUCKET).upload(filePath, file, {
      contentType: file.type,
      upsert: false,
    });
    if (uploadError) return { error: `Erro ao enviar arquivo: ${friendlyError(uploadError)}` };
  }

  const { error: statementError } = await supabase.from('bank_statements').insert({
    project_id: parsed.data.project_id,
    account_type: parsed.data.account_type,
    bank_name: parsed.data.bank_name || null,
    agency: parsed.data.agency || null,
    account_number: parsed.data.account_number || null,
    period_start: parsed.data.period_start || null,
    period_end: parsed.data.period_end || null,
    file_path: filePath,
  });

  if (statementError) {
    if (filePath) await supabase.storage.from(BUCKET).remove([filePath]);
    return { error: `Erro ao salvar: ${friendlyError(statementError)}` };
  }

  revalidatePath(`/projetos/${parsed.data.project_id}`);
  return { message: hasFile ? `Extrato de conta ${parsed.data.account_type} anexado.` : 'Dados da conta salvos.' };
}

export async function updateBankStatementInfo(
  _prevState: BankFormState,
  formData: FormData
): Promise<BankFormState> {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };

  const statementId = formData.get('statement_id') as string;
  const projectId = formData.get('project_id') as string;
  const bankName = (formData.get('bank_name') as string) || null;
  const agency = (formData.get('agency') as string) || null;
  const accountNumber = (formData.get('account_number') as string) || null;

  const supabase = await createClient();
  const { data: updated, error } = await supabase
    .from('bank_statements')
    .update({ bank_name: bankName, agency, account_number: accountNumber })
    .eq('id', statementId)
    .select('id');

  if (error) return { error: `Erro ao atualizar dados: ${friendlyError(error)}` };
  if (!updated || updated.length === 0) return { error: NO_PERMISSION };

  revalidatePath(`/projetos/${projectId}`);
  return { message: 'Dados atualizados.' };
}

// "Upgrade" de um registro que só tinha dados do banco (sem arquivo) —
// anexa o extrato de fato (arquivo + período) nesse mesmo registro,
// em vez de criar um novo.
export async function attachStatementFile(
  _prevState: BankFormState,
  formData: FormData
): Promise<BankFormState> {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };

  const statementId = formData.get('statement_id') as string;
  const projectId = formData.get('project_id') as string;
  const periodStart = formData.get('period_start') as string;
  const periodEnd = formData.get('period_end') as string;
  const file = formData.get('file') as File | null;

  if (!periodStart || !periodEnd) return { error: 'Informe o período do extrato.' };
  if (!file || file.size === 0) return { error: 'Selecione o arquivo do extrato.' };
  if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
    return { error: `Arquivo muito grande. Limite de ${MAX_FILE_SIZE_MB}MB.` };
  }
  if (!ALLOWED_TYPES.includes(file.type)) {
    return { error: 'Tipo de arquivo não permitido. Use PDF, JPG, PNG ou WEBP.' };
  }

  const storageCheck = await checkStorage(file.size);
  if (storageCheck.error) return { error: storageCheck.error };

  const supabase = await createClient();

  const uniqueId = crypto.randomUUID();
  const safeFileName = file.name.replace(/[^\w.\-]+/g, '_');
  const filePath = `${projectId}/statements/${uniqueId}-${safeFileName}`;

  const { error: uploadError } = await supabase.storage.from(BUCKET).upload(filePath, file, {
    contentType: file.type,
    upsert: false,
  });
  if (uploadError) return { error: `Erro ao enviar arquivo: ${friendlyError(uploadError)}` };

  const { data: before } = await supabase.from('bank_statements').select('file_path').eq('id', statementId).maybeSingle();

  const { data: updated, error } = await supabase
    .from('bank_statements')
    .update({ period_start: periodStart, period_end: periodEnd, file_path: filePath })
    .eq('id', statementId)
    .select('id');

  if (error) {
    await supabase.storage.from(BUCKET).remove([filePath]);
    return { error: `Erro ao anexar extrato: ${friendlyError(error)}` };
  }
  if (!updated || updated.length === 0) {
    await supabase.storage.from(BUCKET).remove([filePath]);
    return { error: NO_PERMISSION };
  }

  if (before?.file_path && before.file_path !== filePath) {
    await supabase.storage.from(BUCKET).remove([before.file_path]);
  }

  revalidatePath(`/projetos/${projectId}`);
  return { message: 'Extrato anexado.' };
}

export async function deleteBankStatement(statementId: string, _filePath: string | null, projectId: string) {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };

  const supabase = await createClient();

  // Primeiro o registro, depois o arquivo: se o banco recusar, nada se perde.
  const { data: removed, error: dbError } = await supabase.from('bank_statements').delete().eq('id', statementId).select('id, file_path');
  if (dbError) return { error: `Erro ao remover registro: ${friendlyError(dbError)}` };
  if (!removed || removed.length === 0) return { error: NO_PERMISSION };

  const storedPath = removed[0].file_path as string | null;
  if (storedPath) {
    const { error: storageError } = await supabase.storage.from(BUCKET).remove([storedPath]);
    if (storageError) console.error('[excluir] arquivo não removido', storedPath, storageError.message);
  }

  revalidatePath(`/projetos/${projectId}`);
  return { message: 'Removido.' };
}

export async function getStatementFileUrl(filePath: string): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(filePath, 60 * 5);
  if (error) return null;
  return data.signedUrl;
}
