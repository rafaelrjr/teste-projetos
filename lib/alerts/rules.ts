// Regras dos avisos de prazo (funções puras, para testar sem banco).
export const THRESHOLDS = [0, 7, 15, 30];

export function daysBetween(fromDate: string, toDate: string): number {
  const utc = (s: string) => {
    const [y, m, d] = s.slice(0, 10).split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((utc(toDate) - utc(fromDate)) / 86_400_000);
}

// Marco atingido hoje (30, 15, 7 ou 0 dias). null = nada a avisar.
export function deadlineThreshold(today: string, endDate: string): number | null {
  const days = daysBetween(today, endDate);
  if (days < -3) return null; // vencido há tempo: entra só no resumo semanal
  return THRESHOLDS.find((t) => days <= t) ?? null;
}

export const isMonday = (today: string) => new Date(`${today}T12:00:00Z`).getUTCDay() === 1;

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
