import { getDashboardStats, getAvailableYears } from '@/lib/actions/dashboard';
import { getGlobalPendencies } from '@/lib/actions/pendencias';
import { AttentionPanel } from '@/components/dashboard/attention-panel';
import { YearSelect } from '@/components/dashboard/year-select';

function formatCurrency(value: number) {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ ano?: string }>;
}) {
  const params = await searchParams;
  const years = await getAvailableYears();
  const selectedYear = params.ano ? Number(params.ano) : years[0];
  const stats = await getDashboardStats(selectedYear);
  const pendencies = await getGlobalPendencies(100);

  const executionPercentage =
    stats.totalApprovedValue > 0
      ? Math.min(100, Math.round((stats.totalExecutedValue / stats.totalApprovedValue) * 100))
      : 0;
  const balance = stats.totalApprovedValue - stats.totalExecutedValue;
  const inExecutionCount = stats.byStatus.find((s) => s.statusName === 'Em execução')?.count ?? 0;
  const maxStatusCount = Math.max(1, ...stats.byStatus.map((s) => s.count));
  const maxSourceValue = Math.max(1, ...stats.byFundingSource.map((s) => s.value));

  const projectsLine =
    stats.totalProjects === 0
      ? `Nenhum projeto cadastrado em ${selectedYear}`
      : `${stats.totalProjects} ${stats.totalProjects === 1 ? 'projeto' : 'projetos'} em ${selectedYear}` +
        (inExecutionCount > 0 ? `, ${inExecutionCount} em execução` : '');

  return (
    <div className="max-w-6xl">
      <div className="mb-6 flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Dashboard</h1>
          <p className="mt-0.5 text-sm text-gray-500">{projectsLine}</p>
        </div>
        <YearSelect years={years} selected={selectedYear} />
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <AttentionPanel pendencies={pendencies} />

        <section aria-label="Execução financeira" className="self-start rounded-lg border border-gray-200 bg-white p-5">
          <h2 className="text-base font-semibold text-gray-900">Execução em {selectedYear}</h2>
          <p className="mt-3 text-2xl font-semibold tabular-nums text-gray-900">{formatCurrency(stats.totalExecutedValue)}</p>
          <p className="text-sm text-gray-500">executados de {formatCurrency(stats.totalApprovedValue)} aprovados</p>

          <div className="mt-4 h-2 overflow-hidden rounded-full bg-gray-100" role="img" aria-label={`${executionPercentage}% executado`}>
            <div className="h-full rounded-full bg-brand" style={{ width: `${executionPercentage}%` }} />
          </div>
          <div className="mt-2 flex justify-between text-sm">
            <span className="text-gray-500">{executionPercentage}% executado</span>
            <span className="tabular-nums text-gray-700">Saldo {formatCurrency(balance)}</span>
          </div>
        </section>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-2">
        <section>
          <h2 className="mb-3 text-base font-semibold text-gray-900">Projetos por status</h2>
          {stats.byStatus.length === 0 ? (
            <p className="text-sm text-gray-500">Nenhum projeto cadastrado neste ano.</p>
          ) : (
            <ul className="space-y-3">
              {stats.byStatus.map((s) => (
                <li key={s.statusName}>
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="text-gray-700">{s.statusName}</span>
                    <span className="font-medium tabular-nums text-gray-900">{s.count}</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-gray-100">
                    <div className="h-full rounded-full bg-gray-400" style={{ width: `${(s.count / maxStatusCount) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h2 className="mb-3 text-base font-semibold text-gray-900">Por fonte de recurso</h2>
          {stats.byFundingSource.length === 0 ? (
            <p className="text-sm text-gray-500">Nenhum projeto cadastrado neste ano.</p>
          ) : (
            <ul className="space-y-3">
              {stats.byFundingSource.map((s) => (
                <li key={s.sourceName}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate text-gray-700">
                      {s.sourceName} <span className="text-gray-400">({s.count})</span>
                    </span>
                    <span className="shrink-0 font-medium tabular-nums text-gray-900">{formatCurrency(s.value)}</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-gray-100">
                    <div className="h-full rounded-full bg-gray-400" style={{ width: `${(s.value / maxSourceValue) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
