'use server';

import { checkLimit, requireFeature } from '@/lib/billing/entitlements';
import { isHexColor, isReadableBrand } from '@/lib/utils/color';
import { friendlyError } from '@/lib/utils/errors';
import { createClient } from '@/lib/supabase/server';
import { getCachedOrganizationSettings } from '@/lib/data/request';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireAdminContext } from '@/lib/auth/require-admin';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';

// ---------------------------------------------------------------------
// Verificação de admin — toda action aqui exige isso antes de agir.
// ---------------------------------------------------------------------
// Verificação de admin + organização do admin (ver lib/auth/require-admin.ts).
const requireAdmin = requireAdminContext;

// ---------------------------------------------------------------------
// Usuários
// ---------------------------------------------------------------------
export type UserFormState = {
  errors?: Record<string, string[]>;
  error?: string;
  message?: string;
};

export async function listUsers() {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.from('profiles').select('*').order('created_at');
  if (error) throw new Error(error.message);
  return data;
}

const newUserSchema = z.object({
  email: z.string().email('E-mail inválido'),
  password: z.string().min(8, 'A senha precisa ter ao menos 8 caracteres'),
  full_name: z.string().min(1, 'Nome é obrigatório'),
  role: z.enum(['admin', 'gestor', 'colaborador']),
});

export async function createUserAccount(
  _prevState: UserFormState,
  formData: FormData
): Promise<UserFormState> {
  let organizationId: string;
  try {
    organizationId = (await requireAdmin()).organizationId;
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Não autorizado.' };
  }

  const raw = Object.fromEntries(formData.entries());
  const parsed = newUserSchema.safeParse(raw);
  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  const limit = await checkLimit('users');
  if (limit.error) return { error: limit.error };

  const admin = createAdminClient();

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: parsed.data.email,
    password: parsed.data.password,
    email_confirm: true,
  });

  if (createError || !created.user) {
    const already = (createError?.message ?? '').toLowerCase().includes('already');
    return {
      error: already
        ? 'Não foi possível criar este usuário. Confira se o e-mail já não está em uso.'
        : 'Não foi possível criar o usuário agora. Tente novamente.',
    };
  }

  const { error: profileError } = await admin.from('profiles').insert({
    id: created.user.id,
    full_name: parsed.data.full_name,
    role: parsed.data.role,
    organization_id: organizationId,
  });

  if (profileError) {
    // Usuário de auth foi criado mas o perfil falhou — remove o usuário
    // de auth para não deixar uma conta "fantasma" sem perfil.
    await admin.auth.admin.deleteUser(created.user.id);
    return { error: `Erro ao salvar perfil: ${friendlyError(profileError)}` };
  }

  revalidatePath('/configuracoes');
  return { message: `Usuário ${parsed.data.email} criado com sucesso.` };
}

export async function updateUserRole(userId: string, role: 'admin' | 'gestor' | 'colaborador') {
  let organizationId: string;
  try {
    organizationId = (await requireAdmin()).organizationId;
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Não autorizado.' };
  }

  // A chave de serviço ignora RLS: o filtro por organização é obrigatório aqui.
  const admin = createAdminClient();
  const { error } = await admin.from('profiles').update({ role }).eq('id', userId).eq('organization_id', organizationId);
  if (error) return { error: `Erro ao atualizar papel: ${friendlyError(error)}` };

  revalidatePath('/configuracoes');
  return { message: 'Papel atualizado.' };
}

export async function toggleUserActive(userId: string, active: boolean) {
  let organizationId: string;
  try {
    organizationId = (await requireAdmin()).organizationId;
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Não autorizado.' };
  }

  const admin = createAdminClient();
  const { error } = await admin.from('profiles').update({ active }).eq('id', userId).eq('organization_id', organizationId);
  if (error) return { error: `Erro ao atualizar usuário: ${friendlyError(error)}` };

  revalidatePath('/configuracoes');
  return { message: active ? 'Usuário reativado.' : 'Usuário desativado.' };
}

// ---------------------------------------------------------------------
// Dados da instituição
// ---------------------------------------------------------------------
const orgSchema = z.object({
  company_name: z.string().min(1, 'Nome é obrigatório'),
  cnpj: z.string().optional(),
  address: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().optional(),
  about: z.string().max(300, 'Use no máximo 300 caracteres').optional(),
  brand_color: z.string().optional(),
});

export async function getOrganizationSettings() {
  // Versão com cache por requisição (lib/data/request.ts): o layout, o título da aba e a página
  // pedem as mesmas configurações e agora o banco é consultado uma vez só.
  return getCachedOrganizationSettings();
}

export async function updateOrganizationSettings(
  _prevState: UserFormState,
  formData: FormData
): Promise<UserFormState> {
  let userId: string;
  let organizationId: string;
  try {
    const result = await requireAdmin();
    userId = result.userId;
    organizationId = result.organizationId;
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Não autorizado.' };
  }

  const raw = Object.fromEntries(formData.entries());
  const parsed = orgSchema.safeParse(raw);
  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  const brandColor = parsed.data.brand_color?.trim() || null;
  if (brandColor) {
    if (!isHexColor(brandColor)) return { error: 'Cor inválida.' };
    if (!isReadableBrand(brandColor)) {
      return { error: 'Essa cor é clara demais: o texto branco dos botões ficaria difícil de ler. Escolha uma cor mais escura.' };
    }
  }

  const supabase = await createClient();
  const logoFile = formData.get('logo') as File | null;
  let logoPath: string | undefined;

  if (logoFile && logoFile.size > 0) {
    const LOGO_TYPES: Record<string, string> = {
      'image/png': 'png',
      'image/jpeg': 'jpg',
      'image/webp': 'webp',
      'image/svg+xml': 'svg',
    };
    const ext = LOGO_TYPES[logoFile.type];
    if (!ext) {
      return { error: 'A logo precisa ser uma imagem PNG, JPG, WEBP ou SVG.' };
    }
    if (logoFile.size > 2 * 1024 * 1024) {
      return { error: 'A logo pode ter no máximo 2 MB.' };
    }
    // Pasta própria da organização (a política de storage exige o ID dela como 1º nível).
    logoPath = `${organizationId}/logo-${Date.now()}.${ext}`;
    const { error: uploadError } = await supabase.storage
      .from('organization-assets')
      .upload(logoPath, logoFile, { upsert: true, contentType: logoFile.type });
    if (uploadError) return { error: `Erro ao enviar a logo: ${friendlyError(uploadError)}` };
  }

  const { data: existing } = await supabase.from('organization_settings').select('id').limit(1).maybeSingle();

  const updatePayload = {
    company_name: parsed.data.company_name,
    cnpj: parsed.data.cnpj || null,
    address: parsed.data.address || null,
    phone: parsed.data.phone || null,
    email: parsed.data.email || null,
    about: parsed.data.about || null,
    ...(formData.has('brand_color') && !(await requireFeature('brand_color')).error ? { brand_color: brandColor } : {}),
    updated_by: userId,
    ...(formData.get('email_alerts_shown') === '1' ? { email_alerts: formData.get('email_alerts') === 'on' } : {}),
    ...(logoPath ? { logo_path: logoPath } : {}),
    // O assistente de configuração inicial envia este campo ao concluir.
    ...(formData.get('complete_onboarding') === '1' ? { onboarding_completed_at: new Date().toISOString() } : {}),
  };

  const { error } = existing
    ? await supabase.from('organization_settings').update(updatePayload).eq('id', existing.id)
    : await supabase.from('organization_settings').insert({ ...updatePayload, organization_id: organizationId });

  if (error) return { error: `Erro ao salvar: ${friendlyError(error)}` };

  revalidatePath('/configuracoes');
  revalidatePath('/', 'layout');
  return { message: 'Dados da instituição atualizados.' };
}
