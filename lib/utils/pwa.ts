// Endereço do ícone do app (tela inicial do celular), gerado em /pwa-icon/[tamanho] com a logo e a
// cor da instituição. Sem 'use server': são funções simples que só montam texto.
export function appIconUrl(
  logoPath: string | null | undefined,
  color: string | null | undefined,
  size: number,
  maskable = false
): string {
  const q = new URLSearchParams();
  if (logoPath) q.set('p', logoPath);
  if (color && /^#[0-9a-fA-F]{6}$/.test(color)) q.set('c', color.slice(1));
  if (maskable) q.set('m', '1');
  const s = q.toString();
  return `/pwa-icon/${size}${s ? `?${s}` : ''}`;
}
