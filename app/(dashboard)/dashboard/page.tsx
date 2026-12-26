import { getDashboardStats, getAvailableYears } from '@/lib/actions/dashboard';
import { getGlobalPendencies } from '@/lib/actions/pendencias';
import { StatCard } from '@/components/dashboard/stat-card';
import { PendencyStatCard } from '@/components/dashboard/pendency-stat-card';
import { YearSelect } from '@/components/dashboard/year-select';
import { PendencyList } from '@/components/projetos/pendency-list';
import { FolderKanban, Wallet, TrendingUp } from 'lucide-react';

function formatCurrency(value: number) {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatCompactCurrency(value: number) {
  // Padrão brasileiro: "R$ 1,25 mi" e "R$ 850 mil".
  if (value >= 1_000_000) return `R$ ${(value / 1_000_000).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} mi`;
  if (value >= 1_000) return `R$ ${Math.round(value / 1_000).toLocaleString('pt-BR')} mil`;
  return formatCurrency(value);
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ ano?: string }>;
}) {
  const params = await searchParams;
  const years = await getAvailableYears();
  const requestedYear = Number(params.ano);
  const selectedYear = Number.isInteger(requestedYear) && requestedYear >= 2000 && requestedYear <= 2100 ? requestedYear : years[0];
  const stats = await getDashboardStats(selectedYear);
  const pendencies = await getGlobalPendencies(100);

  const executionPercentage =
    stats.totalApprovedValue > 0
      ? Math.round((stats.totalExecutedValue / stats.totalApprovedValue) * 100)
      : 0;

  const inExecutionCount = stats.runningCount;

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Dashboard</h1>
          <p className="mt-0.5 text-sm text-gray-500">Panorama dos projetos em {selectedYear}</p>
        </div>
        <YearSelect years={years} selected={selectedYear} />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total de Projetos"
          value={String(stats.totalProjects)}
          hint={`${inExecutionCount} em execução`}
          icon={FolderKanban}
          variant="blue"
        />
        <StatCard
          label="Valor Aprovado"
          value={formatCompactCurrency(stats.totalApprovedValue)}
          hint="Atualizado em tempo real"
          icon={Wallet}
          variant="green"
        />
        <StatCard
          label="Valor Executado"
          value={formatCompactCurrency(stats.totalExecutedValue)}
          hint={`${executionPercentage}% do valor aprovado`}
          icon={TrendingUp}
          variant="navy"
        />
        <PendencyStatCard pendencies={pendencies} />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-gray-200 bg-white p-5">
          <h2 className="mb-4 text-sm font-bold text-gray-900">Projetos por status</h2>
          <div className="space-y-3">
            {stats.byStatus.map((s) => (
              <div key={s.statusName} className="flex items-center justify-between text-sm">
                <span className="text-gray-500">{s.statusName}</span>
                <span className="font-semibold text-gray-900">{s.count}</span>
              </div>
            ))}
            {stats.byStatus.length === 0 && (
              <p className="text-sm text-gray-400">Nenhum projeto cadastrado neste ano.</p>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-5">
          <h2 className="mb-4 text-sm font-bold text-gray-900">Por fonte de recurso</h2>
          <div className="space-y-3">
            {stats.byFundingSource.map((s) => (
              <div key={s.sourceName} className="flex items-center justify-between text-sm">
                <span className="text-gray-500">
                  {s.sourceName} ({s.count})
                </span>
                <span className="font-semibold text-gray-900">{formatCurrency(s.value)}</span>
              </div>
            ))}
            {stats.byFundingSource.length === 0 && (
              <p className="text-sm text-gray-400">Nenhum projeto cadastrado neste ano.</p>
            )}
          </div>
        </div>
      </div>

      <div className="mt-5 rounded-2xl border border-gray-200 bg-white p-5">
        <h2 className="mb-4 text-sm font-bold text-gray-900">O que precisa da sua atenção</h2>
        <PendencyList pendencies={pendencies} showProjectCode dismissible />
      </div>
    </div>
  );
}
