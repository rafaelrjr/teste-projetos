import type { Cycle } from './cycle';
import { discountedCents } from './coupon';

// Regras puras: o que muda na assinatura quando o Asaas avisa de um evento.
// (Sem acesso a banco, para poder ser testado isoladamente.)
export type SubState = {
  status: string;
  plan_key: string;
  pending_plan_key: string | null;
  current_period_end: string | null;
  grace_until: string | null;
  trial_ends_at?: string | null;
  billing_cycle?: Cycle;
  price_cents?: number | null;
  pending_cycle?: Cycle | null;
  pending_price_cents?: number | null;
  discount_percent?: number | null;
  discount_left?: number | null;
  full_price_cents?: number | null;
};

export const GRACE_DAYS = 7;

function addMonths(d: Date, months: number): Date {
  const r = new Date(d.getTime());
  const day = r.getUTCDate();
  r.setUTCMonth(r.getUTCMonth() + months);
  if (r.getUTCDate() < day) r.setUTCDate(0); // 31/jan + 1 mês = 28 ou 29/fev
  return r;
}

export const isPaidEvent = (event: string) => event === 'PAYMENT_CONFIRMED' || event === 'PAYMENT_RECEIVED';

export function patchForEvent(event: string, sub: SubState, now: Date, paidCents?: number | null): Record<string, unknown> | null {
  if (sub.status === 'courtesy') return null; // cortesia é do dono: pagamento não mexe

  switch (event) {
    case 'PAYMENT_CONFIRMED':
    case 'PAYMENT_RECEIVED': {
      const currentEnd = sub.current_period_end ? new Date(sub.current_period_end) : null;
      // Quem cancelou e voltou não perde o tempo que já tinha pago.
      const keepsTime = sub.status === 'active' || sub.status === 'canceled';
      // Quem paga antes do fim do teste não perde os dias grátis.
      const trialEnd = sub.status === 'trialing' && sub.trial_ends_at ? new Date(sub.trial_ends_at) : null;
      const paidUntil = trialEnd ?? (keepsTime ? currentEnd : null);
      const base = paidUntil && paidUntil > now ? paidUntil : now;
      // A troca agendada só vale quando chega a cobrança no valor novo (não a antiga, paga depois).
      const applyPending = !sub.pending_price_cents || !paidCents || paidCents === sub.pending_price_cents;
      const cycle: Cycle = (applyPending ? sub.pending_cycle : null) ?? sub.billing_cycle ?? 'monthly';
      const price = (applyPending ? sub.pending_price_cents : null) ?? paidCents ?? sub.price_cents ?? null;
      // Cobrança com cupom: o valor contratado continua sendo o cheio e o desconto perde uma parcela.
      const left = sub.discount_left ?? 0;
      const discounted = left > 0 && !!sub.full_price_cents && !!sub.discount_percent
        && paidCents === discountedCents(sub.full_price_cents, sub.discount_percent);
      return {
        status: 'active',
        ...(applyPending
          ? { plan_key: sub.pending_plan_key ?? sub.plan_key, pending_plan_key: null, pending_cycle: null, pending_price_cents: null }
          : {}),
        billing_cycle: cycle,
        price_cents: discounted ? sub.full_price_cents : price,
        ...(discounted ? { discount_left: left - 1 } : {}),
        current_period_end: addMonths(base, cycle === 'yearly' ? 12 : 1).toISOString(),
        grace_until: null,
        asaas_last_invoice_url: null,
      };
    }
    case 'PAYMENT_OVERDUE':
      // Só quem já era assinante entra em carência; o teste grátis segue seu próprio prazo.
      if (sub.status !== 'active') return null;
      return { status: 'past_due', grace_until: new Date(now.getTime() + GRACE_DAYS * 86_400_000).toISOString() };
    case 'PAYMENT_REFUNDED':
    case 'PAYMENT_CHARGEBACK_REQUESTED':
      if (sub.status !== 'active') return null;
      return { status: 'past_due', grace_until: now.toISOString() };
    case 'SUBSCRIPTION_DELETED':
    case 'SUBSCRIPTION_INACTIVATED':
      if (sub.status === 'canceled') return null;
      // No teste, apagar a cobrança só desfaz a escolha do plano; o teste segue até o fim.
      if (sub.status === 'trialing') return { pending_plan_key: null, pending_cycle: null, pending_price_cents: null, asaas_last_invoice_url: null };
      return { status: 'canceled', pending_plan_key: null, pending_cycle: null, pending_price_cents: null };
    default:
      return null;
  }
}
