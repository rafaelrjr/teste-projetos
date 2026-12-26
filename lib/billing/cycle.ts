// Mensal x anual (funções puras, usadas no servidor e nas telas).
export type Cycle = 'monthly' | 'yearly';

export const toCycle = (v: unknown): Cycle => (v === 'yearly' ? 'yearly' : 'monthly');

// Preço atual da tabela para o ciclo escolhido. null = o plano não é vendido nesse ciclo.
export function planPriceCents(plan: { price_cents: number; price_yearly_cents?: number | null }, cycle: Cycle): number | null {
  const cents = cycle === 'yearly' ? plan.price_yearly_cents : plan.price_cents;
  return cents && cents > 0 ? cents : null;
}

export const perCycle = (cycle: Cycle) => (cycle === 'yearly' ? '/ano' : '/mês');
