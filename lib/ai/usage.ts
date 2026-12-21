import { createClient } from '@/lib/supabase/server';
import { getEntitlements } from '@/lib/billing/entitlements';
import { hasFeature, upgradeMessage } from '@/lib/billing/features';

// Cota mensal de usos da IA por instituição, definida no plano (limits.ai_per_month).
// Sem plano registrado, vale AI_MONTHLY_LIMIT (Vercel) ou 100. Evita custo inesperado e abuso.
const DEFAULT_LIMIT = 100;

export const AI_FILE_LIMIT_BYTES = 20 * 1024 * 1024; // soma dos PDFs enviados
export const AI_MAX_FILES = 5;

export async function reserveAiUse(kind: 'analise' | 'gerador' | 'prestacao'): Promise<{ error?: string }> {
  const ent = await getEntitlements();
  if (!hasFeature(ent, 'ai')) return { error: upgradeMessage('ai') };
  const limit = ent?.limits.ai_per_month ?? (Number(process.env.AI_MONTHLY_LIMIT) || DEFAULT_LIMIT);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Sessão expirada. Entre novamente.' };

  // Mês corrente no horário de Brasília (a cota renova no dia 1º).
  const month = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }).slice(0, 7);
  const since = new Date(`${month}-01T00:00:00-03:00`).toISOString();

  const { count, error: countError } = await supabase
    .from('ai_usage')
    .select('id', { count: 'exact', head: true })
    .gte('created_at', since);
  // Se a tabela ainda não existe (migração pendente), não trava o recurso.
  if (countError) return {};
  if ((count ?? 0) >= limit) {
    return { error: `A cota mensal de usos da IA do seu plano (${limit}) foi atingida. Ela renova no dia 1º do mês; para ter mais, veja os planos em Configurações > Plano e assinatura.` };
  }
  await supabase.from('ai_usage').insert({ user_id: user.id, kind });
  return {};
}
