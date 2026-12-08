// Não tem 'use server' aqui de propósito: é uma função síncrona simples
// (só monta uma URL), e um arquivo com 'use server' exige que TODA função
// exportada seja assíncrona — colocar essa função lá quebra o build.
// NEXT_PUBLIC_SUPABASE_URL é uma env var pública, então esta função pode
// rodar tanto no servidor quanto no client sem problema.
export function getPublicLogoUrl(logoPath: string | null | undefined): string | null {
  if (!logoPath) return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return `${url}/storage/v1/object/public/organization-assets/${logoPath}`;
}
