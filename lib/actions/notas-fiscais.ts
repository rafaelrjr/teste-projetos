'use server';

import { friendlyError } from '@/lib/utils/errors';
import { createClient } from '@/lib/supabase/server';
import { currentUserIsStaff } from '@/lib/auth/is-staff';
import { revalidatePath } from 'next/cache';
import { requiredAmount } from '@/lib/utils/required-amount';
import { z } from 'zod';
import { checkStorage } from '@/lib/billing/entitlements';

const NO_PERMISSION =
  'Seu perfil não permite alterar este projeto. Peça ao administrador ou gestor da sua instituição.';

const BUCKET = 'project-documents'; // mesmo bucket da Fase 1, subpasta /invoices
const MAX_FILE_SIZE_MB = 10;
const ALLOWED_FILE_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

async function uploadFileOrNull(
  supabase: Awaited<ReturnType<typeof createClient>>,
  projectId: string,
  file: File | null,
  subfolder: string
): Promise<{ path: string | null; error?: string }> {
  if (!file || file.size === 0) return { path: null };

  if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
    return { path: null, error: `Arquivo muito grande. Limite de ${MAX_FILE_SIZE_MB}MB.` };
  }
  if (!ALLOWED_FILE_TYPES.includes(file.type)) {
    return { path: null, error: 'Tipo de arquivo não permitido. Use PDF, JPG, PNG ou WEBP.' };
  }

  const storageCheck = await checkStorage(file.size);
  if (storageCheck.error) return { path: null, error: storageCheck.error };

  const uniqueId = crypto.randomUUID();
  const safeFileName = file.name.replace(/[^\w.\-]+/g, '_');
  const filePath = `${projectId}/${subfolder}/${uniqueId}-${safeFileName}`;

  const { error } = await supabase.storage.from(BUCKET).upload(filePath, file, {
    contentType: file.type,
    upsert: false,
  });

  if (error) return { path: null, error: `Erro ao enviar arquivo: ${friendlyError(error)}` };
  return { path: filePath };
}

export type InvoiceItemInput = {
  budget_item_id: string; // ou o literal 'novo' — ver resolveBudgetItemId abaixo
  new_item_name?: string; // usado só quando budget_item_id === 'novo'
  quantity: number;
  unit_value: number;
};

const NEW_ITEM_MARKER = 'novo';

// Se o lançamento se refere a um item NÃO previsto originalmente no
// orçamento (opção "Outro" no formulário), cria esse item na hora
// (categoria "outro", sem quantidade/valor previstos, já que não fazia
// parte do planejamento) e devolve o id dele para usar no invoice_item.
async function resolveBudgetItemId(
  supabase: Awaited<ReturnType<typeof createClient>>,
  projectId: string,
  item: InvoiceItemInput
): Promise<{ id?: string; error?: string }> {
  const qty = Number(item.quantity);
  const unit = Number(item.unit_value);
  if (!Number.isFinite(qty) || qty <= 0 || qty > 1_000_000) {
    return { error: 'A quantidade de cada item precisa ser maior que zero.' };
  }
  if (!Number.isFinite(unit) || unit < 0 || unit > 9_999_999_999) {
    return { error: 'O valor unitário de cada item não pode ser negativo.' };
  }

  if (item.budget_item_id !== NEW_ITEM_MARKER) {
    if (!/^[0-9a-f-]{36}$/i.test(String(item.budget_item_id))) {
      return { error: 'Item de orçamento inválido.' };
    }
    return { id: item.budget_item_id };
  }

  if (!item.new_item_name?.trim()) {
    return { error: 'Informe a descrição do item não previsto.' };
  }

  const { data: newItem, error } = await supabase
    .from('budget_items')
    .insert({
      project_id: projectId,
      item_name: item.new_item_name.trim(),
      category: 'outro',
      quantity_planned: 0,
      unit_value_planned: 0,
      notes: 'Item não previsto originalmente — adicionado ao vincular uma nota fiscal.',
    })
    .select('id')
    .single();

  if (error || !newItem) {
    return { error: `Erro ao criar item "${item.new_item_name}": ${friendlyError(error)}` };
  }

  return { id: newItem.id };
}

const invoiceSchema = z.object({
  project_id: z.string().uuid(),
  supplier_name: z.string().min(1, 'Fornecedor é obrigatório'),
  supplier_document: z.string().optional(),
  invoice_number: z.string().optional(),
  issue_date: z.string().optional(),
  value: requiredAmount(),
  notes: z.string().optional(),
});

export type InvoiceFormState = {
  errors?: Record<string, string[]>;
  error?: string;
  message?: string;
};

// Cria a NF (cabeçalho) e, na mesma operação, os lançamentos por item
// (invoice_items) — é essa lista que dá baixa na execução de cada item.
export async function createInvoice(
  _prevState: InvoiceFormState,
  formData: FormData
): Promise<InvoiceFormState> {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };

  const raw = Object.fromEntries(formData.entries());
  const parsed = invoiceSchema.safeParse(raw);

  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  let items: InvoiceItemInput[] = [];
  const itemsRaw = formData.get('items_json') as string | null;
  if (itemsRaw) {
    try {
      items = JSON.parse(itemsRaw);
      if (!Array.isArray(items)) throw new Error('formato');
    } catch {
      return { error: 'Erro ao ler os itens vinculados. Tente novamente.' };
    }
  }

  const supabase = await createClient();
  const file = formData.get('file') as File | null;

  const { path: filePath, error: uploadError } = await uploadFileOrNull(
    supabase,
    parsed.data.project_id,
    file,
    'invoices'
  );
  if (uploadError) return { error: uploadError };

  const { data: invoice, error } = await supabase
    .from('invoices')
    .insert({ ...parsed.data, file_path: filePath })
    .select('id')
    .single();

  if (error || !invoice) {
    if (filePath) await supabase.storage.from(BUCKET).remove([filePath]);
    return { error: `Erro ao cadastrar nota fiscal: ${friendlyError(error)}` };
  }

  if (items.length > 0) {
    const rows = [];
    for (const item of items) {
      const resolved = await resolveBudgetItemId(supabase, parsed.data.project_id, item);
      if (resolved.error || !resolved.id) {
        return { error: `Nota fiscal cadastrada, mas ${resolved.error ?? 'erro ao resolver um item'}. Vincule manualmente pela lista.` };
      }
      rows.push({
        invoice_id: invoice.id,
        budget_item_id: resolved.id,
        quantity: item.quantity,
        unit_value: item.unit_value,
        total_value: item.quantity * item.unit_value,
      });
    }
    const { error: itemsError } = await supabase.from('invoice_items').insert(rows);
    if (itemsError) {
      return {
        error: `Nota fiscal cadastrada, mas houve erro ao vincular os itens: ${friendlyError(itemsError)}. Vincule manualmente pela lista.`,
      };
    }
  }

  revalidatePath(`/projetos/${parsed.data.project_id}`);
  return { message: 'Nota fiscal cadastrada.' };
}

// Adiciona um item a uma NF já existente (ex: esqueceu de vincular um
// item na hora de cadastrar).
export async function addInvoiceItem(
  invoiceId: string,
  projectId: string,
  item: InvoiceItemInput
): Promise<InvoiceFormState> {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };

  const supabase = await createClient();

  const resolved = await resolveBudgetItemId(supabase, projectId, item);
  if (resolved.error || !resolved.id) {
    return { error: resolved.error ?? 'Erro ao resolver o item.' };
  }

  const { error } = await supabase.from('invoice_items').insert({
    invoice_id: invoiceId,
    budget_item_id: resolved.id,
    quantity: item.quantity,
    unit_value: item.unit_value,
    total_value: item.quantity * item.unit_value,
  });

  if (error) return { error: `Erro ao vincular item: ${friendlyError(error)}` };

  revalidatePath(`/projetos/${projectId}`);
  return { message: 'Item vinculado.' };
}

export async function removeInvoiceItem(invoiceItemId: string, projectId: string) {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };

  const supabase = await createClient();
  const { data: removed, error } = await supabase.from('invoice_items').delete().eq('id', invoiceItemId).select('id');

  if (error) return { error: `Erro ao remover vínculo: ${friendlyError(error)}` };
  if (!removed || removed.length === 0) return { error: NO_PERMISSION };

  revalidatePath(`/projetos/${projectId}`);
  return { message: 'Vínculo removido.' };
}

const markPaidSchema = z.object({
  invoice_id: z.string().uuid(),
  project_id: z.string().uuid(),
  payment_date: z.string().min(1, 'Data do pagamento é obrigatória'),
});

export async function markInvoiceAsPaid(
  _prevState: InvoiceFormState,
  formData: FormData
): Promise<InvoiceFormState> {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };

  const raw = Object.fromEntries(formData.entries());
  const parsed = markPaidSchema.safeParse(raw);

  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  const supabase = await createClient();
  const file = formData.get('proof_file') as File | null;

  const { path: proofPath, error: uploadError } = await uploadFileOrNull(
    supabase,
    parsed.data.project_id,
    file,
    'payment-proofs'
  );
  if (uploadError) return { error: uploadError };

  const { data: before } = await supabase.from('invoices').select('payment_proof_path').eq('id', parsed.data.invoice_id).maybeSingle();

  const { data: updated, error } = await supabase
    .from('invoices')
    .update({
      payment_status: 'pago',
      payment_date: parsed.data.payment_date,
      ...(proofPath ? { payment_proof_path: proofPath } : {}),
    })
    .eq('id', parsed.data.invoice_id)
    .select('id');

  if (error) {
    return { error: `Erro ao registrar pagamento: ${friendlyError(error)}` };
  }
  if (!updated || updated.length === 0) {
    if (proofPath) await supabase.storage.from(BUCKET).remove([proofPath]);
    return { error: NO_PERMISSION };
  }

  // Comprovante novo substituiu o antigo: apaga o arquivo antigo do Storage.
  if (proofPath && before?.payment_proof_path && before.payment_proof_path !== proofPath) {
    await supabase.storage.from(BUCKET).remove([before.payment_proof_path]);
  }

  revalidatePath(`/projetos/${parsed.data.project_id}`);
  return { message: 'Pagamento registrado.' };
}

export async function revertInvoiceToPending(invoiceId: string, projectId: string) {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };

  const supabase = await createClient();
  const { data: before } = await supabase.from('invoices').select('payment_proof_path').eq('id', invoiceId).maybeSingle();
  const { data: updated, error } = await supabase
    .from('invoices')
    .update({ payment_status: 'pendente', payment_date: null, payment_proof_path: null })
    .eq('id', invoiceId)
    .select('id');

  if (error) return { error: `Erro ao reverter pagamento: ${friendlyError(error)}` };
  if (!updated || updated.length === 0) return { error: NO_PERMISSION };

  if (before?.payment_proof_path) await supabase.storage.from(BUCKET).remove([before.payment_proof_path]);

  revalidatePath(`/projetos/${projectId}`);
  return { message: 'Pagamento revertido para pendente.' };
}

export async function deleteInvoice(invoiceId: string, projectId: string) {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };

  const supabase = await createClient();
  const { data: before } = await supabase.from('invoices').select('file_path, payment_proof_path').eq('id', invoiceId).maybeSingle();
  const { data: removed, error } = await supabase.from('invoices').delete().eq('id', invoiceId).select('id');

  if (error) return { error: `Erro ao remover nota fiscal: ${friendlyError(error)}` };
  if (!removed || removed.length === 0) return { error: NO_PERMISSION };

  const orphanFiles = [before?.file_path, before?.payment_proof_path].filter((x): x is string => Boolean(x));
  if (orphanFiles.length > 0) await supabase.storage.from(BUCKET).remove(orphanFiles);

  revalidatePath(`/projetos/${projectId}`);
  return { message: 'Nota fiscal removida.' };
}

export async function getInvoiceFileUrl(filePath: string): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(filePath, 60 * 5);
  if (error) return null;
  return data.signedUrl;
}
