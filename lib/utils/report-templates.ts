// Modelos de prestação de contas por tipo de financiador.
export type TemplateKey = 'municipal' | 'estadual' | 'federal' | 'empresa' | 'doacao' | 'generico';

export const TEMPLATE_KEYS: TemplateKey[] = ['municipal', 'estadual', 'federal', 'empresa', 'doacao', 'generico'];

export type DocKey =
  | 'relatorio_parcial'
  | 'execucao_objeto'
  | 'execucao_financeira'
  | 'comprovante_despesas'
  | 'metas'
  | 'bens'
  | 'final'
  | 'resultados'
  | 'impacto'
  | 'fotografico'
  | 'relacao_pagamentos'
  | 'declaracao'
  | 'checklist'
  | 'oficio';

export const DOCS: Record<DocKey, { label: string; hint: string }> = {
  relatorio_parcial: { label: 'Relatório parcial de execução do objeto', hint: 'Modelo da prestação parcial do SIGEF: atividades, bens, metas e considerações' },
  execucao_objeto: { label: 'Relatório de execução do objeto', hint: 'Metas, público atendido, resultados e saldos' },
  execucao_financeira: { label: 'Relatório de execução financeira', hint: 'Notas fiscais, itens e resumo financeiro' },
  comprovante_despesas: { label: 'Comprovante de despesas', hint: 'Cada item com nota e fornecedor, com atestado de recebimento' },
  metas: { label: 'Cumprimento das metas', hint: 'Metas do plano e itens do orçamento, previsto × realizado' },
  relacao_pagamentos: { label: 'Relação de pagamentos', hint: 'Cada pagamento com data, fornecedor, nota e valor' },
  declaracao: { label: 'Declaração de aplicação dos recursos', hint: 'Responsabilidade pela correta aplicação e guarda dos documentos' },
  checklist: { label: 'Lista de documentos a anexar', hint: 'O que juntar à prestação, com o que já está no sistema' },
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
    docs: ['oficio', 'execucao_objeto', 'metas', 'execucao_financeira', 'relacao_pagamentos', 'bens', 'resultados', 'fotografico', 'declaracao', 'checklist'],
    recipient: 'Secretaria Municipal responsável',
  },
  estadual: {
    label: 'SIGEF/SC — emenda estadual e editais (FEI, FIA)',
    description: 'Transferência estadual, com prestação de contas parcial e final.',
    docs: ['oficio', 'relatorio_parcial', 'execucao_objeto', 'metas', 'execucao_financeira', 'comprovante_despesas', 'relacao_pagamentos', 'bens', 'final', 'resultados', 'fotografico', 'declaracao', 'checklist'],
    recipient: 'Secretaria de Estado responsável',
  },
  federal: {
    label: 'Emenda federal (Transferegov)',
    description: 'Apoio para os relatórios e anexos da prestação de contas lançada no Transferegov.',
    docs: ['oficio', 'execucao_objeto', 'metas', 'execucao_financeira', 'relacao_pagamentos', 'bens', 'fotografico', 'declaracao', 'checklist'],
    recipient: 'Órgão concedente (ministério ou entidade federal)',
  },
  empresa: {
    label: 'Empresa privada (patrocínio)',
    description: 'Relatório de impacto e uso dos recursos para o patrocinador.',
    docs: ['oficio', 'impacto', 'execucao_financeira', 'fotografico', 'checklist'],
    recipient: 'Empresa apoiadora',
  },
  doacao: {
    label: 'Doação vinculada',
    description: 'Prestação simples para doadores de recurso com destino definido.',
    docs: ['oficio', 'impacto', 'execucao_financeira', 'fotografico', 'checklist'],
    recipient: 'Doador(a)',
  },
  generico: {
    label: 'Modelo geral',
    description: 'Conjunto básico de documentos.',
    docs: ['oficio', 'execucao_objeto', 'execucao_financeira', 'relacao_pagamentos', 'resultados', 'fotografico', 'checklist'],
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
  if (/federal|transferegov|siconv|plataforma \+ brasil|ministerio/.test(n)) return 'federal';
  if (/estadual|estado|fei\b|fia\b|sigef/.test(n)) return 'estadual';
  if (/emenda|municipal|prefeitura|fomento|colaboracao|fundo publico|convenio/.test(n)) return 'municipal';
  if (/empresa|patrocin|privad/.test(n)) return 'empresa';
  if (/doac/.test(n)) return 'doacao';
  return 'generico';
}

export function resolveTemplate(stored: string | null | undefined, fundingName: string | null | undefined): TemplateKey {
  return isTemplateKey(stored) ? stored : guessTemplate(fundingName);
}

// ---------------------------------------------------------------------------------------------
// Lista de documentos a anexar. Baseada no modelo de relatórios da Lei 13.019/2014 (parcerias
// com organizações da sociedade civil), em orientações municipais de Santa Catarina e nos
// tutoriais do Transferegov. Cada instrumento (termo, edital, decreto) pode pedir mais ou
// menos: a lista é um ponto de partida, e o texto do instrumento vale mais.
// auto: o sistema verifica se já há dados lançados; doc: é um dos documentos gerados aqui.
export type ChecklistAuto = 'notas' | 'pagos' | 'extratos' | 'fotos' | 'fornecedores' | 'metas';
export type ChecklistItem = { label: string; note?: string; auto?: ChecklistAuto; doc?: DocKey };

const BASE_PUBLICO: ChecklistItem[] = [
  { label: 'Ofício de encaminhamento', doc: 'oficio' },
  { label: 'Relatório de execução do objeto', doc: 'execucao_objeto' },
  { label: 'Cumprimento das metas', doc: 'metas', note: 'Cadastre as metas na aba Plano de trabalho.', auto: 'metas' },
  { label: 'Relatório de execução financeira', doc: 'execucao_financeira' },
  { label: 'Relação de pagamentos', doc: 'relacao_pagamentos' },
  { label: 'Relação de bens adquiridos', doc: 'bens' },
  { label: 'Relatório fotográfico', doc: 'fotografico', auto: 'fotos' },
  { label: 'Declaração de aplicação dos recursos', doc: 'declaracao' },
  { label: 'Cópia das notas fiscais e demais comprovantes de despesa', note: 'Com o atesto de recebimento do bem ou serviço.', auto: 'notas' },
  { label: 'Comprovantes de pagamento de todas as despesas', note: 'Transferência, PIX ou recibo. Despesa sem pagamento registrado não comprova.', auto: 'pagos' },
  { label: 'Extratos bancários da conta específica e da aplicação financeira', note: 'Do primeiro ao último dia da vigência.', auto: 'extratos' },
  { label: 'Conciliação bancária', note: 'Saídas do extrato batendo com as despesas lançadas.' },
  { label: 'Pesquisa de preços ou orçamentos e certidões dos fornecedores', auto: 'fornecedores' },
  { label: 'Guias de encargos (INSS, FGTS, IRRF, ISS) e folha de pagamento', note: 'Só se o projeto pagou pessoal ou serviços com retenção.' },
  { label: 'Contratos de prestação de serviços ou locação', note: 'Se houver.' },
  { label: 'Listas de presença das atividades', note: 'Se o projeto tem oficinas, aulas, eventos ou atendimentos.' },
  { label: 'Comprovante de devolução de saldo e rendimentos', note: 'Se sobrou recurso ou houve rendimento de aplicação.' },
];

export const CHECKLISTS: Record<TemplateKey, ChecklistItem[]> = {
  municipal: BASE_PUBLICO,
  estadual: [
    ...BASE_PUBLICO.slice(0, 5),
    { label: 'Relatório final de execução do objeto', doc: 'final' },
    ...BASE_PUBLICO.slice(5),
    { label: 'Comprovante da contrapartida', note: 'Se o plano de trabalho prevê contrapartida (inclusive em bens e serviços).' },
    { label: 'Termo de aceitação definitiva ou atesto do objeto', note: 'Se o instrumento ou o edital exigir.' },
    { label: 'Comprovante de inscrição do projeto no CMDCA', note: 'Recursos do FIA.' },
  ],
  federal: [
    { label: 'Ofício de encaminhamento', doc: 'oficio' },
    { label: 'Relatório de execução do objeto (execução física)', doc: 'execucao_objeto', note: 'No Transferegov, o relatório é lançado no próprio sistema. Use este como base.' },
    { label: 'Cumprimento das metas', doc: 'metas', auto: 'metas' },
    { label: 'Relatório de execução financeira', doc: 'execucao_financeira' },
    { label: 'Relação de pagamentos', doc: 'relacao_pagamentos' },
    { label: 'Relação de bens adquiridos', doc: 'bens' },
    { label: 'Relatório fotográfico', doc: 'fotografico', auto: 'fotos' },
    { label: 'Declaração de aplicação dos recursos', doc: 'declaracao' },
    { label: 'Notas fiscais e documentos de liquidação', auto: 'notas' },
    { label: 'Comprovantes de pagamento', auto: 'pagos' },
    { label: 'Extratos da conta específica e da aplicação', auto: 'extratos' },
    { label: 'Conciliação bancária' },
    { label: 'Propostas e pesquisa de preços das contratações', auto: 'fornecedores' },
    { label: 'Listas de presença e demais evidências do público atendido', note: 'Se aplicável.' },
    { label: 'Devolução de saldo ao concedente (GRU ou conta indicada)', note: 'Se sobrou recurso ou rendimento.' },
    { label: 'Registro da prestação de contas no Transferegov', note: 'Lançar os relatórios e anexar os documentos no prazo do instrumento.' },
  ],
  empresa: [
    { label: 'Carta de encaminhamento', doc: 'oficio' },
    { label: 'Relatório de impacto', doc: 'impacto' },
    { label: 'Relatório de execução financeira', doc: 'execucao_financeira' },
    { label: 'Relatório fotográfico', doc: 'fotografico', auto: 'fotos' },
    { label: 'Notas fiscais das compras', auto: 'notas' },
  ],
  doacao: [
    { label: 'Carta de encaminhamento', doc: 'oficio' },
    { label: 'Relatório de impacto', doc: 'impacto' },
    { label: 'Relatório de execução financeira', doc: 'execucao_financeira' },
    { label: 'Relatório fotográfico', doc: 'fotografico', auto: 'fotos' },
    { label: 'Notas fiscais das compras', auto: 'notas' },
  ],
  generico: [
    { label: 'Ofício de encaminhamento', doc: 'oficio' },
    { label: 'Relatório de execução do objeto', doc: 'execucao_objeto' },
    { label: 'Relatório de execução financeira', doc: 'execucao_financeira' },
    { label: 'Relação de pagamentos', doc: 'relacao_pagamentos' },
    { label: 'Relatório fotográfico', doc: 'fotografico', auto: 'fotos' },
    { label: 'Notas fiscais e comprovantes de pagamento', auto: 'notas' },
    { label: 'Extratos bancários', auto: 'extratos' },
  ],
};
