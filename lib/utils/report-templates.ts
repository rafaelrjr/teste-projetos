// Modelos de prestação de contas por tipo de financiador.
export type TemplateKey = 'municipal' | 'estadual' | 'empresa' | 'doacao' | 'generico';

export const TEMPLATE_KEYS: TemplateKey[] = ['municipal', 'estadual', 'empresa', 'doacao', 'generico'];

export type DocKey =
  | 'execucao_objeto'
  | 'execucao_financeira'
  | 'metas'
  | 'bens'
  | 'final'
  | 'resultados'
  | 'impacto'
  | 'fotografico'
  | 'oficio';

export const DOCS: Record<DocKey, { label: string; hint: string }> = {
  execucao_objeto: { label: 'Relatório de execução do objeto', hint: 'Identificação e ações realizadas' },
  execucao_financeira: { label: 'Relatório de execução financeira', hint: 'Notas fiscais, itens e resumo financeiro' },
  metas: { label: 'Cumprimento das metas', hint: 'Quantidade proposta × adquirida, valores e situação' },
  bens: { label: 'Relação de bens adquiridos', hint: 'Bens, quantidade, destinação e local' },
  final: { label: 'Relatório final de execução do objeto', hint: 'Atividades realizadas e considerações finais' },
  resultados: { label: 'Relatório de resultados', hint: 'Benefícios, dificuldades e sustentabilidade' },
  impacto: { label: 'Relatório de impacto', hint: 'Resultados do projeto para o apoiador' },
  fotografico: { label: 'Relatório fotográfico', hint: 'Fotos do projeto com legendas' },
  oficio: { label: 'Ofício / carta de encaminhamento', hint: 'Texto para protocolar a prestação de contas' },
};

export const TEMPLATES: Record<TemplateKey, { label: string; description: string; docs: DocKey[]; recipient: string }> = {
  municipal: {
    label: 'Emenda municipal / recurso municipal',
    description: 'Termo de fomento ou colaboração com o município.',
    docs: ['execucao_objeto', 'execucao_financeira', 'metas', 'bens', 'resultados', 'fotografico', 'oficio'],
    recipient: 'Secretaria Municipal responsável',
  },
  estadual: {
    label: 'Emenda estadual / recursos de edital (FEI, FIA e similares)',
    description: 'Transferência estadual com prestação de contas final.',
    docs: ['execucao_objeto', 'execucao_financeira', 'metas', 'bens', 'final', 'resultados', 'fotografico', 'oficio'],
    recipient: 'Secretaria de Estado responsável',
  },
  empresa: {
    label: 'Empresa privada (patrocínio)',
    description: 'Relatório de impacto e uso dos recursos para o patrocinador.',
    docs: ['impacto', 'execucao_financeira', 'fotografico', 'oficio'],
    recipient: 'Empresa apoiadora',
  },
  doacao: {
    label: 'Doação vinculada',
    description: 'Prestação simples para doadores de recurso com destino definido.',
    docs: ['impacto', 'execucao_financeira', 'fotografico', 'oficio'],
    recipient: 'Doador(a)',
  },
  generico: {
    label: 'Modelo geral',
    description: 'Conjunto básico de documentos.',
    docs: ['execucao_objeto', 'execucao_financeira', 'resultados', 'fotografico', 'oficio'],
    recipient: 'Órgão ou entidade financiadora',
  },
};

export function isTemplateKey(v: unknown): v is TemplateKey {
  return typeof v === 'string' && (TEMPLATE_KEYS as string[]).includes(v);
}

function norm(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

// Quando a fonte não tem modelo escolhido, adivinha pelo nome.
export function guessTemplate(fundingName: string | null | undefined): TemplateKey {
  const n = norm(fundingName ?? '');
  if (/estadual|estado|fei\b|fia\b|sigef/.test(n)) return 'estadual';
  if (/emenda|municipal|prefeitura|fomento|colaboracao|fundo publico|convenio/.test(n)) return 'municipal';
  if (/empresa|patrocin|privad/.test(n)) return 'empresa';
  if (/doac/.test(n)) return 'doacao';
  return 'generico';
}

export function resolveTemplate(stored: string | null | undefined, fundingName: string | null | undefined): TemplateKey {
  return isTemplateKey(stored) ? stored : guessTemplate(fundingName);
}
