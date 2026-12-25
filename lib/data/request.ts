import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';

// Consultas que várias partes da mesma página repetiam (layout raiz, layout do
// painel, gerador de título, página...). Com cache() do React, cada uma roda UMA
// vez por requisição — menos idas ao banco, páginas que abrem mais rápido no celular.

export const getCurrentUser = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
});

export const getCachedOrganizationSettings = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.from('organization_settings').select('*').limit(1).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
});

export const getCurrentProfile = cache(async () => {
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data } = await supabase.from('profiles').select('role, full_name').eq('id', user.id).maybeSingle();
  return data as { role: string; full_name: string | null } | null;
});
