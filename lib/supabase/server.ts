import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

// OBS: sem o generic <Database> de propósito — veja a explicação em
// lib/supabase/client.ts. Mesma lógica aqui.
//
// Uso: `const supabase = await createClient()` dentro de Server Components,
// Server Actions ou Route Handlers.
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options?: Record<string, unknown> }[]) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Chamado a partir de um Server Component (sem permissão de escrita
            // de cookie) — pode ser ignorado se houver middleware renovando a sessão.
          }
        },
      },
    }
  );
}
