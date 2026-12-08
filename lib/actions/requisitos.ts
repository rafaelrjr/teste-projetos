'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';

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

  if (error) return { error: `Erro ao cadastrar requisito: ${error.message}` };

  revalidatePath(`/projetos/${parsed.data.project_id}`);
  return { message: 'Requisito cadastrado.' };
}

export async function updateRequirementStatus(
  requirementId: string,
  projectId: string,
  status: 'atendido' | 'pendente' | 'nao_aplicavel'
) {
  const supabase = await createClient();
  const { error } = await supabase
    .from('project_requirements')
    .update({ status })
    .eq('id', requirementId);

  if (error) return { error: `Erro ao atualizar status: ${error.message}` };

  revalidatePath(`/projetos/${projectId}`);
  return { message: 'Status atualizado.' };
}

export async function deleteRequirement(requirementId: string, projectId: string) {
  const supabase = await createClient();
  const { error } = await supabase.from('project_requirements').delete().eq('id', requirementId);

  if (error) return { error: `Erro ao remover requisito: ${error.message}` };

  revalidatePath(`/projetos/${projectId}`);
  return { message: 'Requisito removido.' };
}
