'use server';

import { friendlyError } from '@/lib/utils/errors';
import { createClient } from '@/lib/supabase/server';
import { currentUserIsStaff } from '@/lib/auth/is-staff';
import { revalidatePath } from 'next/cache';
import { requiredAmount } from '@/lib/utils/required-amount';
import { z } from 'zod';

const NO_PERMISSION =
  'Seu perfil não permite alterar este projeto. Peça ao administrador ou gestor da sua instituição.';

const budgetItemSchema = z.object({
  project_id: z.string().uuid(),
  item_name: z.string().min(1, 'Nome do item é obrigatório'),
  category: z.string().min(1, 'Selecione a categoria'),
  unit: z.string().optional(),
  quantity_planned: requiredAmount(999_999_999),
  unit_value_planned: requiredAmount(),
  notes: z.string().optional(),
});

export type BudgetItemFormState = {
  errors?: Record<string, string[]>;
  error?: string;
  message?: string;
};

export async function createBudgetItem(
  _prevState: BudgetItemFormState,
  formData: FormData
): Promise<BudgetItemFormState> {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };

  const raw = Object.fromEntries(formData.entries());
  const parsed = budgetItemSchema.safeParse(raw);

  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  const supabase = await createClient();
  const { error } = await supabase.from('budget_items').insert(parsed.data);

  if (error) {
    return { error: `Erro ao cadastrar item: ${friendlyError(error)}` };
  }

  revalidatePath(`/projetos/${parsed.data.project_id}`);
  return { message: 'Item adicionado ao orçamento.' };
}

const updateItemSchema = z.object({
  item_id: z.string().uuid(),
  project_id: z.string().uuid(),
  item_name: z.string().min(1, 'Nome do item é obrigatório'),
  category: z.string().min(1, 'Selecione a categoria'),
  unit: z.string().optional(),
  quantity_planned: requiredAmount(999_999_999),
  unit_value_planned: requiredAmount(),
});

// Edita os dados PLANEJADOS do item (nome, categoria, quantidade/valor
// previstos) — para corrigir um cadastro feito por engano. A execução
// (quantidade E valor) não é mais editada por aqui — os dois são
// calculados automaticamente a partir dos itens vinculados às notas
// fiscais (invoice_items), via trigger no banco.
export async function updateBudgetItem(
  _prevState: BudgetItemFormState,
  formData: FormData
): Promise<BudgetItemFormState> {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };

  const raw = Object.fromEntries(formData.entries());
  const parsed = updateItemSchema.safeParse(raw);

  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  const supabase = await createClient();
  const { data: updated, error } = await supabase
    .from('budget_items')
    .update({
      item_name: parsed.data.item_name,
      category: parsed.data.category,
      unit: parsed.data.unit || null,
      quantity_planned: parsed.data.quantity_planned,
      unit_value_planned: parsed.data.unit_value_planned,
    })
    .eq('id', parsed.data.item_id)
    .select('id');

  if (error) {
    return { error: `Erro ao editar item: ${friendlyError(error)}` };
  }
  if (!updated || updated.length === 0) return { error: NO_PERMISSION };

  revalidatePath(`/projetos/${parsed.data.project_id}`);
  return { message: 'Item atualizado.' };
}

export async function deleteBudgetItem(itemId: string, projectId: string) {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };

  const supabase = await createClient();
  // Item usado em nota fiscal não sai: o aviso diz em quais notas ele está.
  const { data: links } = await supabase.from('invoice_items').select('invoices(supplier_name, invoice_number)').eq('budget_item_id', itemId);
  if (links?.length) {
    const names = [
      ...new Set(
        links.map((l) => {
          const nf = l.invoices as unknown as { supplier_name: string; invoice_number: string | null } | null;
          return nf ? `• ${nf.supplier_name}${nf.invoice_number ? ` (NF ${nf.invoice_number})` : ''}` : '• nota fiscal';
        })
      ),
    ];
    return {
      error: `Este item não pode ser excluído porque está em nota fiscal:\n${names.join('\n')}\n\nPara excluir, abra a nota na lista de notas fiscais, toque na lixeira ao lado do item e tente de novo.`,
    };
  }
  const { data: removed, error } = await supabase.from('budget_items').delete().eq('id', itemId).select('id');

  if (error) {
    return { error: `Erro ao remover item: ${friendlyError(error)}` };
  }
  if (!removed || removed.length === 0) return { error: NO_PERMISSION };

  revalidatePath(`/projetos/${projectId}`);
  return { message: 'Item removido.' };
}
