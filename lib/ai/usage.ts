import { createClient } from '@/lib/supabase/server';
import { getEntitlements } from '@/lib/billing/entitlements';
import { hasFeature, upgradeMessage } from '@/lib/billing/features';

// Limite diário de usos da IA por instituição (ajustável pela variável
// AI_DAILY_LIMIT no Vercel). Evita custo inesperado e abuso.
const DEFAULT_LIMIT = 30;

export const AI_FILE_LIMIT_BYTES = 20 * 1024 * 1024; // soma dos PDFs enviados
export const AI_MAX_FILES = 5;

export async function reserveAiUse(kind: 'analise' | 'gerador'): Promise<{ error?: string }> {
  const ent = await getEntitlements();
  if (!hasFeature(ent, 'ai')) return { error: upgradeMessage('ai') };
  const limit = ent?.limits.ai_per_day ?? (Number(process.env.AI_DAILY_LIMIT) || DEFAULT_LIMIT);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Sessão expirada. Entre novamente.' };

  // "Hoje" no horário de Brasília.
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  const since = new Date(`${today}T00:00:00-03:00`).toISOString();

  const { count, error: countError } = await supabase
    .from('ai_usage')
    .select('id', { count: 'exact', head: true })
    .gte('created_at', since);
  // Se a tabela ainda não existe (migração pendente), não trava o recurso.
  if (countError) return {};
  if ((count ?? 0) >= limit) {
    return { error: `O limite diário de usos da IA da sua instituição (${limit}) foi atingido. Tente novamente amanhã.` };
  }
  await supabase.from('ai_usage').insert({ user_id: user.id, kind });
  return {};
}
