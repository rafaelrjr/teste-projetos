// Cálculo da diferença proporcional num upgrade de plano (função pura, testável).
export const MIN_CHARGE_CENTS = 500; // o Asaas não cria cobrança abaixo de R$ 5,00

export function prorate(oldCents: number, newCents: number, periodEnd: string | null, now: Date, months = 1) {
  const diff = Math.max(0, newCents - oldCents);
  const end = periodEnd ? new Date(periodEnd) : null;
  let periodDays = months === 12 ? 365 : 30;
  let remainingDays = periodDays;
  if (end && end > now) {
    const start = new Date(end.getTime());
    start.setUTCMonth(start.getUTCMonth() - months);
    periodDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86_400_000));
    remainingDays = Math.min(periodDays, Math.max(1, Math.ceil((end.getTime() - now.getTime()) / 86_400_000)));
  }
  const amountCents = Math.max(MIN_CHARGE_CENTS, Math.round((diff * remainingDays) / periodDays));
  return { amountCents, remainingDays, periodDays };
}
