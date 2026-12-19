// Cor da marca: valida o hex e gera as variações usadas pelo visual do sistema.
export const DEFAULT_BRAND = '#3B82F6';
export const BRAND_PRESETS = ['#3B82F6', '#0F766E', '#7C3AED', '#C2410C', '#BE185D', '#15803D', '#1D4ED8', '#B45309'];

export function isHexColor(v: unknown): v is string {
  return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
}

function toRgb(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
}

function mix(rgb: [number, number, number], target: number, amount: number): [number, number, number] {
  return rgb.map((c) => Math.round(c + (target - c) * amount)) as [number, number, number];
}

// Luminância relativa (WCAG) e contraste do branco sobre a cor: o texto
// branco dos botões precisa continuar legível (mínimo 3:1).
export function contrastWithWhite(hex: string): number {
  const lin = toRgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  const L = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  return 1.05 / (L + 0.05);
}

export function isReadableBrand(hex: string): boolean {
  return contrastWithWhite(hex) >= 3;
}

// Variáveis CSS lidas pelo Tailwind (canais "r g b").
export function brandCssVars(hex: string | null | undefined): Record<string, string> {
  const base = isHexColor(hex) && isReadableBrand(hex) ? hex : DEFAULT_BRAND;
  const rgb = toRgb(base);
  const ch = (c: [number, number, number]) => c.join(' ');
  return {
    '--brand': ch(rgb),
    '--brand-dark': ch(mix(rgb, 0, 0.18)),
    '--brand-50': ch(mix(rgb, 255, 0.91)),
  };
}
