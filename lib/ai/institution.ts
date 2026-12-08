// Descrição da instituição (campo "Sobre a instituição" em Configurações) usada
// nos prompts de IA. Lê da organização de quem está logado (a RLS já filtra).
type SupabaseLike = {
  from: (table: string) => {
    select: (cols: string) => { limit: (n: number) => { maybeSingle: () => PromiseLike<{ data: { about: string | null } | null }> } };
  };
};

export const DEFAULT_INSTITUTION = 'uma organização da sociedade civil, sem fins lucrativos';

export async function getInstitutionDescription(supabase: unknown): Promise<string> {
  const { data } = await (supabase as SupabaseLike).from('organization_settings').select('about').limit(1).maybeSingle();
  const about = data?.about?.trim();
  return about ? `uma ${about.replace(/^uma?\s+/i, '')}` : DEFAULT_INSTITUTION;
}
