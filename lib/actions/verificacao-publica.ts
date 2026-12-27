'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { requireFeature } from '@/lib/billing/entitlements';
import { currentUserIsStaff } from '@/lib/auth/is-staff';
import { visibleSections } from '@/lib/public-page/sections';

export async function setPublicVerification(
  projectId: string,
  enabled: boolean,
  withFiles: boolean
): Promise<{ error?: string; message?: string }> {
  if (!z.string().uuid().safeParse(projectId).success) return { error: 'Projeto inválido.' };
  if (!(await currentUserIsStaff())) {
    return { error: 'Seu perfil não permite alterar este projeto. Peça ao administrador ou gestor da sua instituição.' };
  }
  if (enabled) {
    const gate = await requireFeature('public_verification');
    if (gate.error) return gate;
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('projects')
    .update({ public_verification_enabled: enabled, public_verification_files: enabled && withFiles })
    .eq('id', projectId)
    .select('id');
  if (error || !data || data.length === 0) return { error: 'Não foi possível salvar. Tente novamente.' };
  revalidatePath(`/projetos/${projectId}`);
  return { message: enabled ? 'Página pública ligada.' : 'Página pública desligada.' };
}

// O que aparece na página pública: partes visíveis e uma mensagem da instituição.
export async function savePublicPageContent(
  projectId: string,
  sections: string[],
  message: string
): Promise<{ error?: string; message?: string }> {
  if (!z.string().uuid().safeParse(projectId).success) return { error: 'Projeto inválido.' };
  if (!(await currentUserIsStaff())) {
    return { error: 'Seu perfil não permite alterar este projeto. Peça ao administrador ou gestor da sua instituição.' };
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('projects')
    .update({ public_sections: visibleSections(sections), public_message: message.trim().slice(0, 600) || null })
    .eq('id', projectId)
    .select('id');
  if (error || !data || data.length === 0) return { error: 'Não foi possível salvar. Tente novamente.' };
  revalidatePath(`/projetos/${projectId}`);
  revalidatePath(`/verificar/${projectId}`);
  return { message: 'Salvo.' };
}
