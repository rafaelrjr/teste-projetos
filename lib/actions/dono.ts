'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { currentOwnerEmail } from '@/lib/auth/owner';
import { friendlyError } from '@/lib/utils/errors';

export type OwnerState = { error?: string; message?: string };

const NOT_OWNER = 'Acesso restrito ao dono do sistema.';
const RESERVED = new Set(['www', 'app', 'admin', 'api', 'login', 'cadastro', 'suporte', 'mail', 'ftp', 'static', 'demo']);

// "AAAA-MM-DD" -> fim desse dia no horário de Brasília.
function endOfDay(d: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  const t = new Date(`${d}T23:59:59-03:00`);
  return Number.isNaN(t.getTime()) ? null : t.toISOString();
}

const subSchema = z.object({
  organization_id: z.string().uuid(),
  plan_key: z.string().min(1).max(40),
  status: z.enum(['trialing', 'active', 'past_due', 'canceled', 'courtesy']),
  trial_ends: z.string().optional(),
  period_end: z.string().optional(),
  grace_until: z.string().optional(),
});

export async function updateSubscriptionByOwner(_prev: OwnerState, formData: FormData): Promise<OwnerState> {
  const owner = await currentOwnerEmail();
  if (!owner) return { error: NOT_OWNER };

  const parsed = subSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { error: 'Dados inválidos.' };
  const d = parsed.data;

  const admin = createAdminClient();
  const { data: plan } = await admin.from('plans').select('key').eq('key', d.plan_key).maybeSingle();
  if (!plan) return { error: 'Plano não encontrado.' };

  const patch: Record<string, unknown> = { plan_key: d.plan_key, status: d.status, updated_at: new Date().toISOString() };
  for (const [field, raw] of [['trial_ends_at', d.trial_ends], ['current_period_end', d.period_end], ['grace_until', d.grace_until]] as const) {
    if (raw === undefined) continue;
    if (raw === '') patch[field] = null;
    else {
      const iso = endOfDay(raw);
      if (!iso) return { error: 'Data inválida.' };
      patch[field] = iso;
    }
  }
  // Atraso sem carência informada: 7 dias a partir de agora.
  if (d.status === 'past_due' && !patch.grace_until) patch.grace_until = new Date(Date.now() + 7 * 86_400_000).toISOString();

  const { error } = await admin.from('subscriptions').update(patch).eq('organization_id', d.organization_id);
  if (error) return { error: friendlyError(error) };

  await admin.from('owner_actions').insert({ owner_email: owner, organization_id: d.organization_id, action: 'assinatura', details: patch });
  revalidatePath('/dono');
  return { message: 'Assinatura atualizada.' };
}

const addrSchema = z.object({
  organization_id: z.string().uuid(),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$/, 'Endereço (slug): use letras minúsculas, números e hífen.'),
  custom_domain: z
    .string()
    .trim()
    .toLowerCase()
    .refine((v) => v === '' || /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(v), 'Domínio inválido (sem https:// e sem barra).'),
});

export async function updateOrganizationAddress(_prev: OwnerState, formData: FormData): Promise<OwnerState> {
  const owner = await currentOwnerEmail();
  if (!owner) return { error: NOT_OWNER };

  const parsed = addrSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' };
  const d = parsed.data;
  if (RESERVED.has(d.slug)) return { error: 'Esse endereço é reservado. Escolha outro.' };

  const admin = createAdminClient();
  const { error } = await admin
    .from('organizations')
    .update({ slug: d.slug, custom_domain: d.custom_domain === '' ? null : d.custom_domain })
    .eq('id', d.organization_id);
  if (error) return { error: error.code === '23505' ? 'Esse endereço ou domínio já está em uso por outra instituição.' : friendlyError(error) };

  await admin.from('owner_actions').insert({ owner_email: owner, organization_id: d.organization_id, action: 'endereco', details: { slug: d.slug, custom_domain: d.custom_domain || null } });
  revalidatePath('/dono');
  return { message: 'Endereço atualizado.' };
}
