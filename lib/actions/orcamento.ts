'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';

const budgetItemSchema = z.object({
  project_id: z.string().uuid(),
  item_name: z.string().min(1, 'Nome do item é obrigatório'),
  category: z.string().min(1, 'Selecione a categoria'),
  unit: z.string().optional(),
  quantity_planned: z.coerce.number().min(0),
  unit_value_planned: z.coerce.number().min(0),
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
  const raw = Object.fromEntries(formData.entries());
  const parsed = budgetItemSchema.safeParse(raw);

  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  const supabase = await createClient();
  const { error } = await supabase.from('budget_items').insert(parsed.data);

  if (error) {
    return { error: `Erro ao cadastrar item: ${error.message}` };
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
  quantity_planned: z.coerce.number().min(0),
  unit_value_planned: z.coerce.number().min(0),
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
  const raw = Object.fromEntries(formData.entries());
  const parsed = updateItemSchema.safeParse(raw);

  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('budget_items')
    .update({
      item_name: parsed.data.item_name,
      category: parsed.data.category,
      unit: parsed.data.unit || null,
      quantity_planned: parsed.data.quantity_planned,
      unit_value_planned: parsed.data.unit_value_planned,
    })
    .eq('id', parsed.data.item_id);

  if (error) {
    return { error: `Erro ao editar item: ${error.message}` };
  }

  revalidatePath(`/projetos/${parsed.data.project_id}`);
  return { message: 'Item atualizado.' };
}

export async function deleteBudgetItem(itemId: string, projectId: string) {
  const supabase = await createClient();
  const { error } = await supabase.from('budget_items').delete().eq('id', itemId);

  if (error) {
    return { error: `Erro ao remover item: ${error.message}` };
  }

  revalidatePath(`/projetos/${projectId}`);
  return { message: 'Item removido.' };
}
