'use server';

import { friendlyError } from '@/lib/utils/errors';
import { createClient } from '@/lib/supabase/server';
import { currentUserIsStaff } from '@/lib/auth/is-staff';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';

const NO_PERMISSION =
  'Seu perfil não permite alterar este projeto. Peça ao administrador ou gestor da sua instituição.';

const requirementSchema = z.object({
  project_id: z.string().uuid(),
  description: z.string().min(1, 'Descrição é obrigatória'),
  category: z.enum(['permitido', 'proibido', 'obrigatorio', 'prazo', 'informativo']),
  status: z.enum(['atendido', 'pendente', 'nao_aplicavel']),
  source_reference: z.string().optional(),
});

export type RequirementFormState = {
  errors?: Record<string, string[]>;
  error?: string;
  message?: string;
};

export async function createRequirement(
  _prevState: RequirementFormState,
  formData: FormData
): Promise<RequirementFormState> {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };

  const raw = Object.fromEntries(formData.entries());
  const parsed = requirementSchema.safeParse(raw);

  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  const supabase = await createClient();
  const { error } = await supabase.from('project_requirements').insert({
    ...parsed.data,
    created_manually: true,
  });

  if (error) return { error: `Erro ao cadastrar requisito: ${friendlyError(error)}` };

  revalidatePath(`/projetos/${parsed.data.project_id}`);
  return { message: 'Requisito cadastrado.' };
}

export async function updateRequirementStatus(
  requirementId: string,
  projectId: string,
  status: 'atendido' | 'pendente' | 'nao_aplicavel'
) {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };

  const supabase = await createClient();
  const { data: updated, error } = await supabase
    .from('project_requirements')
    .update({ status })
    .eq('id', requirementId)
    .select('id');

  if (error) return { error: `Erro ao atualizar status: ${friendlyError(error)}` };
  if (!updated || updated.length === 0) return { error: NO_PERMISSION };

  revalidatePath(`/projetos/${projectId}`);
  return { message: 'Status atualizado.' };
}

export async function deleteRequirement(requirementId: string, projectId: string) {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };

  const supabase = await createClient();
  const { data: removed, error } = await supabase.from('project_requirements').delete().eq('id', requirementId).select('id');

  if (error) return { error: `Erro ao remover requisito: ${friendlyError(error)}` };
  if (!removed || removed.length === 0) return { error: NO_PERMISSION };

  revalidatePath(`/projetos/${projectId}`);
  return { message: 'Requisito removido.' };
}
