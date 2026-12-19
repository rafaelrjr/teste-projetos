import Link from 'next/link';
import type { Entitlements } from '@/lib/billing/features';

const days = (iso: string | null) => (iso ? Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000)) : 0);
const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '');

// Faixa de aviso no topo do sistema (teste grátis acabando, atraso, somente leitura).
export function BillingBanner({ e, isAdmin }: { e: Entitlements | null; isAdmin: boolean }) {
  if (!e || e.status === 'courtesy' || e.status === 'active') return null;

  let tone: 'info' | 'warn' | 'danger' | null = null;
  let text = '';

  if (!e.can_write) {
    tone = 'danger';
    text =
      e.status === 'trialing'
        ? 'O teste grátis terminou. O sistema está somente para consulta: seus dados continuam guardados.'
        : 'A assinatura está inativa. O sistema está somente para consulta: seus dados continuam guardados.';
  } else if (e.status === 'trialing') {
    const d = days(e.trial_ends_at);
    if (d > 5) return null;
    tone = 'warn';
    text = d === 0 ? 'Seu teste grátis termina hoje.' : `Seu teste grátis termina em ${d} ${d === 1 ? 'dia' : 'dias'} (${date(e.trial_ends_at)}).`;
  } else if (e.status === 'past_due') {
    tone = 'warn';
    text = `Pagamento em atraso. Regularize até ${date(e.grace_until)} para não ficar somente em modo de consulta.`;
  } else if (e.status === 'canceled') {
    tone = 'warn';
    text = `Assinatura cancelada: acesso completo até ${date(e.current_period_end)}.`;
  }
  if (!tone) return null;

  const cls = { info: 'bg-blue-50 text-blue-900', warn: 'bg-amber-50 text-amber-900', danger: 'bg-red-50 text-red-900' }[tone];
  return (
    <div className={`mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg px-4 py-2.5 text-sm ${cls}`}>
      <span>{text}</span>
      {isAdmin && (
        <Link href="/configuracoes#plano" className="font-medium underline">
          Ver plano
        </Link>
      )}
    </div>
  );
}
