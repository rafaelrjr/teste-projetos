import { FEATURE_LABEL, STATUS_LABEL, type Entitlements, type Feature, type Usage } from '@/lib/billing/features';

type PlanRow = {
  key: string;
  name: string;
  description: string | null;
  price_cents: number;
  features: Partial<Record<Feature, boolean>>;
  limits: Entitlements['limits'];
};

const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '—');
const money = (cents: number) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0 });
const gb = (mb: number) => `${mb / 1024} GB`;

function Meter({ label, used, limit, format }: { label: string; used: number; limit?: number; format?: (n: number) => string }) {
  const f = format ?? String;
  const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  return (
    <div>
      <div className="flex justify-between text-xs text-gray-600">
        <span>{label}</span>
        <span className="tabular-nums">
          {f(used)}
          {limit ? ` de ${f(limit)}` : ' (sem limite)'}
        </span>
      </div>
      {limit ? (
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-100">
          <div className={`h-full rounded-full ${pct >= 100 ? 'bg-status-danger' : pct >= 80 ? 'bg-status-warn' : 'bg-brand'}`} style={{ width: `${pct}%` }} />
        </div>
      ) : null}
    </div>
  );
}

export function PlanPanel({ entitlements: e, usage: u, plans }: { entitlements: Entitlements | null; usage: Usage | null; plans: PlanRow[] }) {
  if (!e) {
    return <p className="rounded-2xl border border-gray-200 bg-white p-4 text-sm text-gray-500">Informações de plano indisponíveis no momento.</p>;
  }
  const featureKeys = Object.keys(FEATURE_LABEL) as Feature[];
  const storageBytes = u?.storage_bytes ?? null;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-gray-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-lg font-semibold text-gray-900">Plano {e.plan_name}</p>
            <p className="text-xs text-gray-500">
              {STATUS_LABEL[e.status]}
              {e.status === 'trialing' && ` — teste grátis até ${fmtDate(e.trial_ends_at)}`}
              {e.status === 'past_due' && ` — regularize até ${fmtDate(e.grace_until)}`}
              {e.status === 'active' && e.current_period_end && ` — próxima renovação em ${fmtDate(e.current_period_end)}`}
              {e.status === 'canceled' && ` — acesso completo até ${fmtDate(e.current_period_end)}`}
            </p>
          </div>
          {!e.can_write && (
            <span className="rounded-full bg-status-danger/10 px-2.5 py-0.5 text-xs font-semibold text-status-danger">Somente consulta</span>
          )}
        </div>

        {u && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Meter label="Usuários" used={u.users} limit={e.limits.users} />
            <Meter label="Projetos ativos" used={u.active_projects} limit={e.limits.active_projects} />
            {storageBytes != null && (
              <Meter
                label="Armazenamento"
                used={Math.round(storageBytes / 1024 / 1024)}
                limit={e.limits.storage_mb}
                format={(n) => (n >= 1024 ? `${(n / 1024).toFixed(1)} GB` : `${n} MB`)}
              />
            )}
          </div>
        )}
        <p className="mt-4 text-xs text-gray-500">
          Mudança de plano e pagamento online serão liberados em breve. Enquanto isso, fale com o suporte para contratar ou trocar de plano.
        </p>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
        <table className="w-full min-w-[34rem] text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left">
              <th className="p-3 font-medium text-gray-500">Comparar planos</th>
              {plans.map((p) => (
                <th key={p.key} className={`p-3 ${p.key === e.plan_key ? 'text-brand-dark' : 'text-gray-900'}`}>
                  {p.name}
                  <span className="block text-xs font-normal text-gray-500">{money(p.price_cents)}/mês</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {featureKeys.map((f) => (
              <tr key={f} className="border-b border-gray-100">
                <td className="p-3 text-gray-700">{FEATURE_LABEL[f]}</td>
                {plans.map((p) => (
                  <td key={p.key} className="p-3 text-gray-700">{p.features[f] ? 'Sim' : '—'}</td>
                ))}
              </tr>
            ))}
            {([
              ['Usuários', (p: PlanRow) => p.limits.users ?? 'Sem limite'],
              ['Projetos ativos', (p: PlanRow) => p.limits.active_projects ?? 'Sem limite'],
              ['Armazenamento', (p: PlanRow) => (p.limits.storage_mb ? gb(p.limits.storage_mb) : 'Sem limite')],
              ['Usos de IA por dia', (p: PlanRow) => (p.limits.ai_per_day ? p.limits.ai_per_day : '—')],
            ] as [string, (p: PlanRow) => string | number][]).map(([label, get]) => (
              <tr key={label} className="border-b border-gray-100 last:border-0">
                <td className="p-3 text-gray-700">{label}</td>
                {plans.map((p) => (
                  <td key={p.key} className="p-3 tabular-nums text-gray-700">{get(p)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
