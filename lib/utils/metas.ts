import type { GoalStatus, ProjectGoal } from '@/lib/types/projeto';

export const GOAL_STATUS: Record<GoalStatus, string> = {
  nao_iniciada: 'Não iniciada',
  em_andamento: 'Em andamento',
  cumprida: 'Cumprida',
  parcial: 'Parcialmente cumprida',
  superada: 'Superada',
  nao_cumprida: 'Não cumprida',
};

export const GOAL_STATUS_KEYS = Object.keys(GOAL_STATUS) as GoalStatus[];

export const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

// Percentual realizado de uma meta (0 se a quantidade prevista não foi informada).
export function goalPercent(g: Pick<ProjectGoal, 'quantity_planned' | 'quantity_achieved'>) {
  const planned = Number(g.quantity_planned);
  if (!planned) return 0;
  return Math.round((Number(g.quantity_achieved) / planned) * 100);
}
