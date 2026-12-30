'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { currentUserIsStaff } from '@/lib/auth/is-staff';
import { friendlyError } from '@/lib/utils/errors';
import { EXPENSE_TYPES, RESOURCE_SOURCES } from '@/lib/utils/sigef-campos';

const NO_PERMISSION = 'Seu perfil não permite alterar este projeto. Peça ao administrador ou gestor da sua instituição.';

const id = z.string().uuid();
const amount = z.number().min(0).max(999_999_999).nullable();
const schema = z.object({
  project_id: id,
  counterpart_financial: amount,
  counterpart_goods: amount,
  items: z.array(z.object({
    id,
    expense_type: z.enum(EXPENSE_TYPES as [string, ...string[]]).nullable(),
    resource_source: z.enum(RESOURCE_SOURCES as [string, ...string[]]).nullable(),
    budget_code: z.string().max(100).nullable(),
  })).max(1000),
  goals: z.array(z.object({ id, steps: z.string().max(4000).nullable() })).max(200),
});

export async function saveSigefExtras(input: z.input<typeof schema>): Promise<{ error?: string; message?: string }> {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };
  const p = schema.safeParse(input);
  if (!p.success) return { error: 'Confira os valores e o tamanho dos textos.' };
  const { project_id, items, goals, ...counterpart } = p.data;
  const supabase = await createClient();

  const saved = await supabase.from('projects').update(counterpart).eq('id', project_id).select('id');
  if (saved.error) return { error: friendlyError(saved.error) };
  if (!saved.data?.length) return { error: NO_PERMISSION };

  const results = await Promise.all([
    ...items.map(({ id: rowId, ...row }) => supabase.from('budget_items').update(row).eq('id', rowId).eq('project_id', project_id)),
    ...goals.map(({ id: rowId, ...row }) => supabase.from('project_goals').update(row).eq('id', rowId).eq('project_id', project_id)),
  ]);
  const failed = results.find((r) => r.error);
  if (failed?.error) return { error: friendlyError(failed.error) };

  revalidatePath(`/projetos/${project_id}`);
  return { message: 'Salvo. O roteiro já usa estes dados.' };
}
