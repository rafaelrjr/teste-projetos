// Partes da página pública do QR Code que a instituição pode mostrar ou esconder.
export const PUBLIC_SECTIONS = {
  orcamento: 'Itens do orçamento',
  notas: 'Notas fiscais e pagamentos',
  extratos: 'Extratos bancários',
  fotos: 'Fotos de comprovação',
  documentos: 'Documentos do projeto',
  requisitos: 'Regras e requisitos',
} as const;

export type PublicSection = keyof typeof PUBLIC_SECTIONS;
export const ALL_PUBLIC_SECTIONS = Object.keys(PUBLIC_SECTIONS) as PublicSection[];

// Nulo (nunca configurado) = tudo aparece, como sempre foi.
export function visibleSections(value: unknown): PublicSection[] {
  return Array.isArray(value) ? ALL_PUBLIC_SECTIONS.filter((s) => value.includes(s)) : ALL_PUBLIC_SECTIONS;
}
