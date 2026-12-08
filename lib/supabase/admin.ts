import { createClient as createSupabaseClient } from '@supabase/supabase-js';

// OBS: sem o generic <Database> de propósito — veja a explicação em
// lib/supabase/client.ts. Mesma lógica aqui.
//
// ATENÇÃO: este cliente usa a SUPABASE_SERVICE_ROLE_KEY, que ignora todas
// as regras de RLS. Só pode ser importado dentro de Server Actions que já
// verificaram que quem está chamando é admin — nunca deve ser exposto a
// nenhum componente client.
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error(
      'SUPABASE_SERVICE_ROLE_KEY não configurada. Necessária para criar usuários pela tela de Configurações.'
    );
  }

  return createSupabaseClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
