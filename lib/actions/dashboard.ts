'use server';

import { createClient } from '@/lib/supabase/server';

export type DashboardStats = {
  totalProjects: number;
  totalApprovedValue: number;
  totalExecutedValue: number;
  byStatus: { statusName: string; count: number }[];
  runningCount: number;
  byFundingSource: { sourceName: string; count: number; value: number }[];
};

export async function getDashboardStats(year: number): Promise<DashboardStats> {
  const supabase = await createClient();

  const { data: projects, error } = await supabase
    .from('projects')
    .select('approved_value, funding_sources(name), project_statuses(name, is_running), budget_items(total_value_executed)')
    .eq('year', year);

  if (error) throw new Error(error.message);

  const rows = projects ?? [];

  const totalProjects = rows.length;
  const totalApprovedValue = rows.reduce((sum, p) => sum + (p.approved_value ?? 0), 0);
  const totalExecutedValue = rows.reduce(
    (sum, p) =>
      sum +
      (p.budget_items ?? []).reduce(
        (s: number, item: { total_value_executed: number }) => s + (item.total_value_executed ?? 0),
        0
      ),
    0
  );

  const byStatusMap = new Map<string, number>();
  const byFundingMap = new Map<string, { count: number; value: number }>();

  let runningCount = 0;
  for (const p of rows) {
    if ((p.project_statuses as unknown as { is_running: boolean } | null)?.is_running) runningCount++;
    const statusName = (p.project_statuses as unknown as { name: string } | null)?.name ?? 'Sem status';
    byStatusMap.set(statusName, (byStatusMap.get(statusName) ?? 0) + 1);

    const sourceName = (p.funding_sources as unknown as { name: string } | null)?.name ?? 'Sem fonte';
    const current = byFundingMap.get(sourceName) ?? { count: 0, value: 0 };
    byFundingMap.set(sourceName, {
      count: current.count + 1,
      value: current.value + (p.approved_value ?? 0),
    });
  }

  return {
    totalProjects,
    totalApprovedValue,
    totalExecutedValue,
    runningCount,
    byStatus: Array.from(byStatusMap.entries()).map(([statusName, count]) => ({ statusName, count })),
    byFundingSource: Array.from(byFundingMap.entries()).map(([sourceName, v]) => ({
      sourceName,
      count: v.count,
      value: v.value,
    })),
  };
}

export async function getAvailableYears(): Promise<number[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('projects')
    .select('year')
    .order('year', { ascending: false });

  if (error) throw new Error(error.message);
  const years = Array.from(new Set((data ?? []).map((p) => p.year)));
  return years.length > 0 ? years : [new Date().getFullYear()];
}
