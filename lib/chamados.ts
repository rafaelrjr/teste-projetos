export const TICKET_KINDS: Record<string, string> = {
  melhoria: 'Melhoria no sistema',
  sugestao: 'Sugestão',
  adaptacao: 'Adaptação / personalização',
  modelo: 'Modelo de prestação de contas (enviar arquivos)',
  problema: 'Problema encontrado',
};
export const TICKET_STATUS: Record<string, string> = {
  novo: 'Recebido',
  em_analise: 'Em análise',
  aprovado: 'Aprovado para desenvolvimento',
  em_desenvolvimento: 'Em desenvolvimento',
  concluido: 'Concluído',
  recusado: 'Não será feito agora',
};
export const MAX_TICKET_FILES = 6;
export const MAX_TICKET_FILE_MB = 4; // limite da Vercel por envio é 4,5 MB
