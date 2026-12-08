import { createBrowserClient } from '@supabase/ssr';

// OBS: sem o generic <Database> de propósito — o arquivo lib/types/database.ts
// ainda é um placeholder (não os tipos reais gerados do seu projeto Supabase),
// e usá-lo como generic aqui pode confundir a checagem de tipos do TypeScript
// em consultas específicas, quebrando o build. Depois de rodar
// `npm run db:types` (veja o README), pode voltar a usar
// `createBrowserClient<Database>(...)` normalmente.
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
