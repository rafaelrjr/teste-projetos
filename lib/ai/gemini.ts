import { GoogleGenerativeAI } from '@google/generative-ai';

// Modelo gratuito, com bom limite diário e suporte nativo a leitura de PDF
// (não precisamos de biblioteca separada de extração de texto — o próprio
// modelo lê o PDF diretamente).
const MODEL_NAME = 'gemini-3.6-flash';

export function getGeminiModel() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY não configurada. Adicione sua chave gratuita do Google AI Studio no .env.local.'
    );
  }
  const genAI = new GoogleGenerativeAI(apiKey);
  return genAI.getGenerativeModel({ model: MODEL_NAME });
}

// O Gemini às vezes retorna "503 Service Unavailable" quando o modelo está
// sob alta demanda momentânea (problema do lado do Google, não do nosso
// código) — isso costuma se resolver sozinho em segundos. Em vez de mostrar
// erro na primeira tentativa, tentamos de novo algumas vezes com uma pausa
// curta entre elas.
export async function generateContentWithRetry(
  model: ReturnType<typeof getGeminiModel>,
  parts: Parameters<ReturnType<typeof getGeminiModel>['generateContent']>[0],
  maxRetries = 3
) {
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await model.generateContent(parts);
    } catch (err) {
      lastError = err;
      const message = err instanceof Error ? err.message : '';
      const isOverloaded = message.includes('503') || message.includes('overloaded') || message.includes('high demand');

      if (!isOverloaded || attempt === maxRetries) {
        throw err;
      }
      // Espera crescente entre tentativas (1.5s, 3s, ...) antes de tentar de novo.
      await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
    }
  }

  throw lastError;
}

// O modelo às vezes envolve o JSON em ```json ... ``` mesmo quando
// instruído a não fazer isso — esta função limpa antes de parsear.
export function parseJsonResponse<T>(text: string): T {
  const cleaned = text.replace(/```json|```/g, '').trim();
  return JSON.parse(cleaned) as T;
}

// Mensagem amigável para qualquer falha na chamada da IA.
export function friendlyAiError(err: unknown): string {
  const message = err instanceof Error ? err.message : '';
  console.error('[ia]', message);
  const lower = message.toLowerCase();
  if (message.includes('GEMINI_API_KEY')) return 'O recurso de IA não está disponível no momento. Fale com o administrador do sistema.';
  if (message.includes('503') || lower.includes('overloaded') || lower.includes('high demand')) {
    return 'O serviço de IA está com alta demanda. Aguarde um minuto e tente de novo.';
  }
  if (message.includes('429') || lower.includes('quota') || lower.includes('rate')) {
    return 'O limite de uso da IA foi atingido. Tente novamente mais tarde.';
  }
  if (lower.includes('safety') || lower.includes('blocked') || lower.includes('candidate')) {
    return 'A IA não conseguiu analisar este documento. Tente com outro arquivo.';
  }
  if (lower.includes('json') || lower.includes('unexpected token')) {
    return 'A IA devolveu uma resposta incompleta. Tente novamente.';
  }
  return 'Não foi possível usar a IA agora. Tente novamente em instantes.';
}
