import Link from 'next/link';
import { perCycle, planPriceCents, toCycle, type Cycle } from '@/lib/billing/cycle';
import { PlanButton, CancelButton } from '@/components/billing/plan-actions';
import { CouponProvider, CouponField } from '@/components/billing/coupon-field';
import { discountedCents } from '@/lib/billing/coupon';
import { FEATURE_LABEL, STATUS_LABEL, type Entitlements, type Feature, type Usage } from '@/lib/billing/features';

type PlanRow = {
  key: string;
  name: string;
  description: string | null;
  price_cents: number;
  price_yearly_cents: number | null;
  features: Partial<Record<Feature, boolean>>;
  limits: Entitlements['limits'];
};

const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '—');
const money = (cents: number) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: cents % 100 ? 2 : 0 });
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

export type BillingExtra = { price_cents: number | null; pending_cycle: Cycle | null; pending_plan_key: string | null; asaas_last_invoice_url: string | null; has_asaas: boolean; discount_percent?: number | null; discount_left?: number | null };

export function PlanPanel({
  entitlements: e,
  usage: u,
  plans,
  extra,
  canPay = false,
  isAdmin = false,
  view,
}: {
  entitlements: Entitlements | null;
  usage: Usage | null;
  plans: PlanRow[];
  extra?: BillingExtra | null;
  canPay?: boolean;
  isAdmin?: boolean;
  view?: Cycle;
}) {
  if (!e) {
    return <p className="rounded-2xl border border-gray-200 bg-white p-4 text-sm text-gray-500">Informações de plano indisponíveis no momento.</p>;
  }
  const featureKeys = Object.keys(FEATURE_LABEL) as Feature[];
  const storageBytes = u?.storage_bytes ?? null;
  const currentCycle = toCycle(e.billing_cycle);
  const hasYearly = plans.some((p) => planPriceCents(p, 'yearly'));
  const shown: Cycle = hasYearly ? view ?? currentCycle : 'monthly';
  const paying = e.status === 'active' || e.status === 'past_due';
  const cycleLabel = (c: Cycle) => (c === 'yearly' ? 'anual' : 'mensal');

  return (
    <CouponProvider>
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

        {paying && extra?.price_cents ? (
          <p className="mt-1 text-xs text-gray-600">Valor contratado: {money(extra.price_cents)}{perCycle(currentCycle)} (cobrança {cycleLabel(currentCycle)})</p>
        ) : null}
        {(extra?.discount_left ?? 0) > 0 && extra?.discount_percent ? (
          <p className="mt-1 text-xs text-green-700">
            Cupom aplicado: {extra.discount_percent}% de desconto em {extra.discount_left === 1 ? '1 cobrança' : `${extra.discount_left} cobranças`}
            {paying && extra.price_cents ? ` (${money(discountedCents(extra.price_cents, extra.discount_percent))} em vez de ${money(extra.price_cents)}). Trocar de plano encerra o desconto.` : '.'}
          </p>
        ) : null}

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
        {extra?.pending_plan_key && !extra.asaas_last_invoice_url && e.status === 'active' && (
          <p className="mt-4 rounded-md bg-blue-50 p-3 text-xs text-blue-900">
            Troca agendada: a partir da próxima renovação{e.current_period_end ? ` (${fmtDate(e.current_period_end)})` : ''} seu plano passa a ser o {plans.find((p) => p.key === extra.pending_plan_key)?.name ?? ''}, com cobrança {cycleLabel(toCycle(extra.pending_cycle ?? currentCycle))}. Até lá nada muda.
          </p>
        )}
        {extra?.pending_plan_key && extra.asaas_last_invoice_url && e.status === 'trialing' && e.can_write && (
          <p className="mt-4 rounded-md bg-blue-50 p-3 text-xs text-blue-900">
            Você escolheu o plano {plans.find((p) => p.key === extra.pending_plan_key)?.name ?? ''}. A primeira cobrança vence em {fmtDate(e.trial_ends_at)}, no fim do teste, e o plano é liberado quando o pagamento for confirmado.{' '}
            <a href={extra.asaas_last_invoice_url} target="_blank" rel="noreferrer" className="font-medium underline">Abrir fatura</a>
          </p>
        )}
        {extra?.pending_plan_key && extra.asaas_last_invoice_url && !(e.status === 'trialing' && e.can_write) && (
          <p className="mt-4 rounded-md bg-amber-50 p-3 text-xs text-amber-900">
            Pagamento do plano {plans.find((p) => p.key === extra.pending_plan_key)?.name ?? ''} aguardando confirmação.{' '}
            <a href={extra.asaas_last_invoice_url} target="_blank" rel="noreferrer" className="font-medium underline">Abrir fatura</a>
          </p>
        )}
        {e.status !== 'courtesy' && isAdmin && (
          <p className="mt-4 text-xs text-gray-500">
            {canPay ? (
              <>
                Escolha o plano na tabela abaixo. O pagamento é feito em uma página segura (Pix, boleto ou cartão) e a renovação é automática, por mês ou por ano.{' '}
                {e.status === 'trialing' && e.can_write && 'Assinando durante o teste, a primeira cobrança só vence quando o teste acabar. '}
                {e.status === 'active' && extra?.has_asaas && <CancelButton />}
              </>
            ) : (
              'O pagamento online ainda não está disponível. Fale com o suporte para contratar ou trocar de plano.'
            )}
          </p>
        )}
      </div>

      {hasYearly && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {(['monthly', 'yearly'] as Cycle[]).map((c) => (
            <Link key={c} href={`/configuracoes?ciclo=${c === 'yearly' ? 'anual' : 'mensal'}#plano`} scroll={false}
              className={`rounded-full px-3 py-1.5 font-medium ${shown === c ? 'bg-brand text-white' : 'border border-gray-300 bg-white text-gray-700'}`}>
              {c === 'yearly' ? 'Pagar por ano' : 'Pagar por mês'}
            </Link>
          ))}
        </div>
      )}

      {canPay && isAdmin && e.status !== 'courtesy' && e.status !== 'active' && <CouponField cycle={shown} />}

      <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
        <table className="w-full text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left">
              <th className="p-2 font-medium text-gray-500 sm:p-3">Comparar planos</th>
              {plans.map((p) => {
                const cents = planPriceCents(p, shown);
                const isCurrent = paying && p.key === e.plan_key && shown === currentCycle;
                const keep = isCurrent && e.status === 'active' && Boolean(extra?.pending_plan_key);
                return (
                  <th key={p.key} className={`p-2 sm:p-3 ${p.key === e.plan_key ? 'text-brand-dark' : 'text-gray-900'}`}>
                    {p.name}
                    <span className="block text-xs font-normal text-gray-500">{cents ? `${money(cents)}${perCycle(shown)}` : 'Só mensal'}</span>
                    {shown === 'yearly' && cents && p.price_cents * 12 > cents ? (
                      <span className="block text-xs font-normal text-green-700">economia de {money(p.price_cents * 12 - cents)}</span>
                    ) : null}
                    {canPay && isAdmin && e.status !== 'courtesy' && cents && (!(e.status === 'active' && isCurrent) || keep) && (
                      <PlanButton planKey={p.key} cycle={shown} label={keep ? 'Manter este' : e.status === 'active' ? 'Trocar para este' : 'Assinar'} />
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {featureKeys.map((f) => (
              <tr key={f} className="border-b border-gray-100">
                <td className="p-2 text-gray-700 sm:p-3">{FEATURE_LABEL[f]}</td>
                {plans.map((p) => (
                  <td key={p.key} className="p-2 text-gray-700 sm:p-3">{p.features[f] ? 'Sim' : '—'}</td>
                ))}
              </tr>
            ))}
            {([
              ['Usuários', (p: PlanRow) => p.limits.users ?? 'Sem limite'],
              ['Projetos ativos', (p: PlanRow) => p.limits.active_projects ?? 'Sem limite'],
              ['Armazenamento', (p: PlanRow) => (p.limits.storage_mb ? gb(p.limits.storage_mb) : 'Sem limite')],
              ['Usos de IA por mês', (p: PlanRow) => (p.limits.ai_per_month ? p.limits.ai_per_month : '—')],
            ] as [string, (p: PlanRow) => string | number][]).map(([label, get]) => (
              <tr key={label} className="border-b border-gray-100 last:border-0">
                <td className="p-2 text-gray-700 sm:p-3">{label}</td>
                {plans.map((p) => (
                  <td key={p.key} className="p-3 tabular-nums text-gray-700">{get(p)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
    </CouponProvider>
  );
}
