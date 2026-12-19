// Traduz erros do banco/Storage em frases que o usuário entende. O erro
// técnico completo vai para o log do servidor (Vercel > Logs), não para a tela.
type AnyError = { message?: string; code?: string; statusCode?: string | number } | null | undefined;

export function friendlyError(error: AnyError): string {
  const code = error?.code ?? '';
  const msg = error?.message ?? '';
  if (msg) console.error('[erro]', code, msg);

  if (msg.includes('billing_guard')) {
    return 'A assinatura da instituição está inativa, então o sistema está somente para consulta. Regularize em Configurações > Plano e assinatura.';
  }

  // Mensagens que nós mesmos escrevemos nas regras do banco (RAISE EXCEPTION) já são claras.
  if (code === 'P0001' && msg) return msg;

  switch (code) {
    case '23505':
      return 'Já existe um registro igual a este.';
    case '23503':
      return 'Este registro está ligado a outros dados e não pode ser alterado assim.';
    case '23502':
      return 'Faltou preencher um campo obrigatório.';
    case '23514':
      return 'Algum valor informado não é permitido. Confira datas, quantidades e valores.';
    case '22003':
      return 'Um dos valores informados é grande demais.';
    case '22007':
    case '22008':
      return 'Data inválida.';
    case '22P02':
      return 'Algum dado está em formato inválido.';
    case '42501':
      return 'Você não tem permissão para fazer isso.';
  }
  const lower = msg.toLowerCase();
  if (lower.includes('row-level security')) return 'Você não tem permissão para fazer isso.';
  if (lower.includes('exceeded the maximum') || lower.includes('too large') || String(error?.statusCode) === '413') {
    return 'O arquivo é grande demais.';
  }
  if (lower.includes('mime type') || lower.includes('not allowed')) return 'Este tipo de arquivo não é permitido.';
  if (lower.includes('network') || lower.includes('fetch failed')) return 'Falha de conexão. Tente novamente.';
  return 'Tente novamente. Se o erro continuar, avise o suporte.';
}
