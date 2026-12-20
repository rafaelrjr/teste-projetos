// Regras puras: o que muda na assinatura quando o Asaas avisa de um evento.
// (Sem acesso a banco, para poder ser testado isoladamente.)
export type SubState = {
  status: string;
  plan_key: string;
  pending_plan_key: string | null;
  current_period_end: string | null;
  grace_until: string | null;
};

export const GRACE_DAYS = 7;

function addMonth(d: Date): Date {
  const r = new Date(d.getTime());
  const day = r.getUTCDate();
  r.setUTCMonth(r.getUTCMonth() + 1);
  if (r.getUTCDate() < day) r.setUTCDate(0); // 31/jan + 1 mês = 28 ou 29/fev
  return r;
}

export function patchForEvent(event: string, sub: SubState, now: Date): Record<string, unknown> | null {
  if (sub.status === 'courtesy') return null; // cortesia é do dono: pagamento não mexe

  switch (event) {
    case 'PAYMENT_CONFIRMED':
    case 'PAYMENT_RECEIVED': {
      const currentEnd = sub.current_period_end ? new Date(sub.current_period_end) : null;
      const base = sub.status === 'active' && currentEnd && currentEnd > now ? currentEnd : now;
      return {
        status: 'active',
        plan_key: sub.pending_plan_key ?? sub.plan_key,
        pending_plan_key: null,
        current_period_end: addMonth(base).toISOString(),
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
      return { status: 'canceled', pending_plan_key: null };
    default:
      return null;
  }
}
