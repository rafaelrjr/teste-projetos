// Rendimentos da aplicação e devoluções ao financiador (cálculos puros).
export type YieldEntry = {
  id: string;
  project_id: string;
  kind: 'rendimento' | 'devolucao';
  origin: 'rendimento' | 'saldo';
  movement_date: string; // AAAA-MM-DD
  amount: number | string;
  description: string | null;
  file_path: string | null;
};

const cents = (v: number | string) => Math.round(Number(v) * 100);

export function summarizeYields(entries: YieldEntry[]) {
  let earned = 0;
  let returnedYield = 0;
  let returnedBalance = 0;
  for (const e of entries) {
    if (e.kind === 'rendimento') earned += cents(e.amount);
    else if (e.origin === 'saldo') returnedBalance += cents(e.amount);
    else returnedYield += cents(e.amount);
  }
  return {
    earned: earned / 100,
    returnedYield: returnedYield / 100,
    returnedBalance: returnedBalance / 100,
    returned: (returnedYield + returnedBalance) / 100,
    pending: Math.max(earned - returnedYield, 0) / 100,
  };
}

export const yieldLabel = (e: Pick<YieldEntry, 'kind' | 'origin'>) =>
  e.kind === 'rendimento' ? 'Rendimento da aplicação' : e.origin === 'saldo' ? 'Devolução de saldo não utilizado' : 'Devolução de rendimentos';
