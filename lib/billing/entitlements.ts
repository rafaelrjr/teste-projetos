import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';
import { hasFeature, upgradeMessage, type Entitlements, type Feature, type Usage } from './features';

// Plano e limites da instituição de quem está logado (null se a migração ainda não foi aplicada).
export const getEntitlements = cache(async (): Promise<Entitlements | null> => {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc('org_entitlements');
    if (error || !data) return null;
    return data as Entitlements;
  } catch {
    return null;
  }
});

export const getUsage = cache(async (): Promise<Usage | null> => {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc('org_usage');
    if (error || !data) return null;
    return data as Usage;
  } catch {
    return null;
  }
});

// Para Server Actions: { error } se o plano não inclui a funcionalidade.
export async function requireFeature(f: Feature): Promise<{ error?: string }> {
  const e = await getEntitlements();
  return hasFeature(e, f) ? {} : { error: upgradeMessage(f) };
}

export type LimitName = 'users' | 'active_projects';

// { error } se criar mais um item passaria do limite do plano.
export async function checkLimit(name: LimitName): Promise<{ error?: string }> {
  const [e, u] = await Promise.all([getEntitlements(), getUsage()]);
  if (!e || !u) return {};
  const limit = e.limits[name];
  if (limit == null) return {};
  if (u[name] >= limit) {
    const what = name === 'users' ? 'usuários' : 'projetos ativos';
    return { error: `Seu plano (${e.plan_name}) permite até ${limit} ${what}. Veja as opções de plano em Configurações > Plano e assinatura.` };
  }
  return {};
}
