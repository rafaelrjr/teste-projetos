// Explicações curtas de cada campo do projeto. Usadas no assistente de cadastro
// e no formulário completo, para a pessoa tirar a dúvida ali mesmo.
export type FieldHelp = { label: string; hint: string; example?: string };

const HELP = {
  code: {
    label: 'Código interno',
    hint: 'Um identificador seu para encontrar o projeto depois. Cada projeto precisa de um código diferente. Costuma ser o ano seguido de um número.',
    example: '2026-020',
  },
  year: {
    label: 'Ano',
    hint: 'Ano de referência do projeto. É por ele que o painel inicial agrupa os projetos.',
    example: String(new Date().getFullYear()),
  },
  title: {
    label: 'Título',
    hint: 'O nome do projeto, como está no edital ou no termo.',
    example: 'Equipamentos para a enfermagem',
  },
  object: {
    label: 'Objeto',
    hint: 'Em uma ou duas frases, o que o projeto vai fazer ou comprar.',
    example: 'Aquisição de camas hospitalares e climatização',
  },
  funding_source_id: {
    label: 'Fonte de recurso',
    hint: 'De onde vem o dinheiro. As opções são cadastradas em Configurações. Se escolher uma fonte de emenda, aparece o campo do número da emenda.',
    example: 'Emenda Parlamentar',
  },
  status_id: {
    label: 'Status',
    hint: 'Em que etapa o projeto está agora. Importante: sem status, o projeto não aparece nos avisos de vigência do painel.',
    example: 'Em execução',
  },
  parliamentary_amendment_number: {
    label: 'Número da emenda',
    hint: 'Número da emenda parlamentar que financia o projeto, se houver.',
    example: '45120001',
  },
  granting_partner: {
    label: 'Concedente / Parceiro',
    hint: 'Quem repassa o recurso: prefeitura, secretaria, empresa, fundação etc.',
    example: 'Secretaria Municipal de Saúde',
  },
  edital_number: {
    label: 'Nº do edital',
    hint: 'Número do edital ou chamamento que originou o projeto, se existir.',
    example: '04/2026',
  },
  term_type: {
    label: 'Tipo de termo',
    hint: 'Como o projeto foi formalizado. As opções ficam em Configurações.',
    example: 'Termo de Fomento',
  },
  term_number: {
    label: 'Nº do termo',
    hint: 'Número do termo, convênio ou contrato. É obrigatório para gerar a declaração de recebimento.',
    example: '025/2026',
  },
  tr_number: {
    label: 'Nº do TR',
    hint: 'Número do Termo de Referência, quando houver. Sai impresso nas etiquetas de patrimônio.',
    example: '12/2026',
  },
  signature_date: {
    label: 'Data de assinatura',
    hint: 'Dia em que o termo ou contrato foi assinado.',
  },
  start_date: {
    label: 'Início da vigência',
    hint: 'Primeiro dia em que o projeto pode ser executado.',
  },
  end_date: {
    label: 'Fim da vigência',
    hint: 'Último dia do prazo. O sistema avisa quando faltarem 30 dias ou menos.',
  },
  approved_value: {
    label: 'Valor aprovado (R$)',
    hint: 'Total liberado para o projeto. Digite só números: os dois últimos dígitos são os centavos (digitar 5000000 vira R$ 50.000,00).',
    example: 'R$ 50.000,00',
  },
  counterpart_value: {
    label: 'Contrapartida (R$)',
    hint: 'Valor que a própria instituição coloca, se o termo exigir. Se não houver, deixe R$ 0,00.',
    example: 'R$ 0,00',
  },
  notes: {
    label: 'Observações',
    hint: 'Anotações internas livres. Não aparecem na página pública de conferência.',
  },
} satisfies Record<string, FieldHelp>;

export type ProjectHelpKey = keyof typeof HELP;

// Tipado como FieldHelp para que `example` seja opcional em qualquer campo.
export const PROJECT_HELP: Record<ProjectHelpKey, FieldHelp> = HELP;
