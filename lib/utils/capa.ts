// O que pode aparecer na capa do projeto impresso. A pessoa marca o que quer em cada projeto.
export type CoverKey =
  | 'funding'
  | 'instrument'
  | 'granting'
  | 'parliamentarian'
  | 'amendment'
  | 'edital'
  | 'term'
  | 'process'
  | 'tr'
  | 'signature'
  | 'value'
  | 'period'
  | 'contact';

// "line": entram na linha abaixo do título. "block": blocos fixos no rodapé da capa.
export const COVER_OPTIONS: { key: CoverKey; label: string; kind: 'line' | 'block' }[] = [
  { key: 'funding', label: 'Fonte de recurso', kind: 'line' },
  { key: 'instrument', label: 'Tipo de instrumento', kind: 'line' },
  { key: 'granting', label: 'Concedente / parceiro', kind: 'line' },
  { key: 'parliamentarian', label: 'Parlamentar', kind: 'line' },
  { key: 'amendment', label: 'Nº da emenda', kind: 'line' },
  { key: 'edital', label: 'Nº do edital', kind: 'line' },
  { key: 'term', label: 'Nº do termo', kind: 'line' },
  { key: 'process', label: 'Nº do processo', kind: 'line' },
  { key: 'tr', label: 'Nº do TR', kind: 'line' },
  { key: 'signature', label: 'Data de assinatura', kind: 'line' },
  { key: 'value', label: 'Valor do projeto', kind: 'block' },
  { key: 'period', label: 'Vigência', kind: 'block' },
  { key: 'contact', label: 'Endereço e contato da instituição', kind: 'block' },
];

export const DEFAULT_COVER: CoverKey[] = ['funding', 'granting', 'amendment', 'value', 'period', 'contact'];

export function resolveCover(raw: unknown): CoverKey[] {
  if (!Array.isArray(raw)) return DEFAULT_COVER;
  const valid = new Set(COVER_OPTIONS.map((o) => o.key));
  return raw.filter((k): k is CoverKey => typeof k === 'string' && valid.has(k as CoverKey));
}
