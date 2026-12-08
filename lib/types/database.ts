// PLACEHOLDER — substitua este arquivo pelo tipo real gerado do Supabase:
//
//   1. Aplique a migration em supabase/migrations/ no seu projeto Supabase
//   2. Rode: npm run db:types (ajuste o SEU_PROJECT_ID no package.json antes)
//
// Isso gera os tipos exatos de todas as tabelas/colunas/enums automaticamente,
// então os selects/inserts no código já saem com autocomplete e checagem de tipo.

export type Database = {
  public: {
    Tables: Record<string, { Row: Record<string, unknown> }>;
    Enums: Record<string, string>;
  };
};
