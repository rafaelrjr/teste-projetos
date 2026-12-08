// Vocabulários cadastráveis por organização (tabela vocabulary_items).
// Este arquivo é "puro" (sem acesso a banco) — pode ser usado em Server e Client
// Components. A leitura/gravação está em lib/actions/vocabulario.ts.

export type VocabKind = 'term_type' | 'budget_category' | 'document_type' | 'supplier_document_type';

export type VocabItem = {
  id: string;
  kind: VocabKind;
  key: string;
  label: string;
  sort_order: number;
  active: boolean;
};

export const VOCAB_SECTIONS: { kind: VocabKind; title: string; hint: string }[] = [
  {
    kind: 'term_type',
    title: 'Tipos de instrumento',
    hint: 'Como o projeto é formalizado (ex: Termo de Fomento, Convênio, Contrato). Aparece na ficha do projeto, nas etiquetas e na declaração de recebimento.',
  },
  {
    kind: 'budget_category',
    title: 'Categorias de item de orçamento',
    hint: 'Como os itens do orçamento são classificados (ex: Bem permanente, Custeio, Obra).',
  },
  {
    kind: 'document_type',
    title: 'Tipos de documento do projeto',
    hint: 'Classificação dos documentos-base anexados ao projeto (ex: Edital, Plano de Trabalho, Lei).',
  },
  {
    kind: 'supplier_document_type',
    title: 'Tipos de documento de fornecedor',
    hint: 'Documentos de regularidade e cotação dos fornecedores (ex: Orçamento, CND Federal).',
  },
];

// Rótulos usados se um valor gravado não existir mais na lista da organização
// (ex: dados antigos). Evita aparecer a "chave" crua na tela.
export const DEFAULT_LABELS: Record<VocabKind, Record<string, string>> = {
  term_type: {
    termo_fomento: 'Termo de Fomento',
    termo_colaboracao: 'Termo de Colaboração',
    convenio: 'Convênio',
    contrato: 'Contrato',
    acordo_cooperacao: 'Acordo de Cooperação',
    outro: 'Outro',
  },
  budget_category: {
    permanente: 'Bem permanente',
    custeio: 'Custeio',
    obra: 'Obra',
    outro: 'Outro',
  },
  document_type: {
    edital: 'Edital',
    termo_fomento: 'Termo de Fomento',
    termo_colaboracao: 'Termo de Colaboração',
    plano_trabalho: 'Plano de Trabalho',
    termo_referencia: 'Termo de Referência',
    lei: 'Lei',
    resolucao: 'Resolução',
    manual: 'Manual',
    instrucao_normativa: 'Instrução Normativa',
    anexo: 'Anexo',
    outro: 'Outro',
  },
  supplier_document_type: {
    orcamento: 'Orçamento/Cotação',
    cnd_federal: 'CND Federal',
    cnd_estadual: 'CND Estadual',
    cnd_municipal: 'CND Municipal',
    cnd_fgts: 'CRF — FGTS',
    cnd_trabalhista: 'CNDT — Trabalhista',
    contrato_social: 'Contrato Social / Cartão CNPJ',
    outro: 'Outro',
  },
};

// chave -> rótulo (inclui itens desativados, para registros antigos continuarem legíveis)
export function vocabLabels(items: VocabItem[], kind: VocabKind): Record<string, string> {
  const map: Record<string, string> = { ...DEFAULT_LABELS[kind] };
  for (const it of items) if (it.kind === kind) map[it.key] = it.label;
  return map;
}

// Opções para <select>: só as ativas, na ordem cadastrada. Se o registro que está
// sendo editado usa um item já desativado, ele continua na lista (currentKey).
export function vocabOptions(items: VocabItem[], kind: VocabKind, currentKey?: string | null) {
  return items
    .filter((it) => it.kind === kind && (it.active || it.key === currentKey))
    .sort((a, b) => a.sort_order - b.sort_order || a.label.localeCompare(b.label))
    .map((it) => ({ value: it.key, label: it.label }));
}
