// Seções que podem entrar no relatório (na ordem em que aparecem nele) e
// as opções de formato. Compartilhado entre a página do relatório (servidor)
// e a barra de opções (navegador) para os dois sempre concordarem.
export const REPORT_SECTIONS = [
  { key: 'resumo', label: 'Resumo' },
  { key: 'plano', label: 'Plano de trabalho, metas e andamento' },
  { key: 'orcamento', label: 'Itens do orçamento — previsto x executado' },
  { key: 'notas', label: 'Notas fiscais e pagamentos' },
  { key: 'fornecedores', label: 'Documentação de fornecedores — orçamentos, CNDs e regularidade' },
  { key: 'fotos', label: 'Fotos de comprovação' },
  { key: 'extratos', label: 'Extratos bancários' },
  { key: 'requisitos', label: 'Conformidade — requisitos do edital/termo' },
  { key: 'pendencias', label: 'Pendências no momento da emissão' },
  { key: 'documentos', label: 'Documentos-base' },
] as const;

export type ReportSectionKey = (typeof REPORT_SECTIONS)[number]['key'];
export type ReportMode = 'resumido' | 'completo';

const ALL_KEYS: ReportSectionKey[] = REPORT_SECTIONS.map((s) => s.key);

// Lê as opções da URL (?modo=completo&secoes=notas,fotos). Qualquer valor
// inválido cai no padrão: formato resumido e todas as seções.
export function parseReportOptions(modo?: string, secoes?: string): { mode: ReportMode; sections: ReportSectionKey[] } {
  const mode: ReportMode = modo === 'completo' ? 'completo' : 'resumido';

  const requested = (secoes ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s): s is ReportSectionKey => (ALL_KEYS as string[]).includes(s));

  // Mantém sempre a ordem oficial das seções, não a ordem da URL.
  const sections = secoes === undefined || requested.length === 0 ? ALL_KEYS : ALL_KEYS.filter((k) => requested.includes(k));

  return { mode, sections };
}
