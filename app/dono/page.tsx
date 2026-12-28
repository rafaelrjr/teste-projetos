import Link from 'next/link';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireOwnerPage } from '@/lib/auth/owner';
import { OrgControls } from '@/components/dono/org-controls';
import { PurgeForm } from '@/components/dono/purge-form';
import { brDate, canDelete, deletionDate } from '@/lib/billing/retention';
import { todayInBrazil } from '@/lib/alerts/certificates';
import { STATUS_LABEL, type SubscriptionStatus } from '@/lib/billing/features';
import { PRODUCT_NAME } from '@/lib/product';

export const dynamic = 'force-dynamic';
export const metadata = { title: `Painel do dono · ${PRODUCT_NAME}` };

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '—');
const money = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0 });

export default async function DonoPage() {
  await requireOwnerPage();
  const admin = createAdminClient();

  const [{ data: orgs }, { data: settings }, { data: subs }, { data: plans }, { data: profiles }, { data: projects }, { data: actions }, { data: leads }] = await Promise.all([
    admin.from('organizations').select('id, slug, custom_domain, created_at').order('created_at', { ascending: false }),
    admin.from('organization_settings').select('organization_id, company_name, cnpj, email'),
    admin.from('subscriptions').select('*'),
    admin.from('plans').select('key, name, price_cents').order('sort_order'),
    admin.from('profiles').select('organization_id').eq('active', true),
    admin.from('projects').select('organization_id'),
    admin.from('owner_actions').select('id, owner_email, organization_id, action, details, created_at').order('created_at', { ascending: false }).limit(15),
    admin.from('leads').select('id, name, email, phone, institution, message, created_at').order('created_at', { ascending: false }).limit(50),
  ]);

  // Consulta separada: antes do SQL da retenção as colunas não existem e a seção só não aparece.
  const { data: inactive } = await admin
    .from('organizations')
    .select('id, slug, inactive_since, retention_stage, retention_final_at')
    .not('inactive_since', 'is', null)
    .order('inactive_since');
  const today = todayInBrazil();

  const count = (rows: { organization_id: string }[] | null) => {
    const m = new Map<string, number>();
    for (const r of rows ?? []) m.set(r.organization_id, (m.get(r.organization_id) ?? 0) + 1);
    return m;
  };
  const users = count(profiles);
  const projs = count(projects);
  const setBy = new Map((settings ?? []).map((s) => [s.organization_id as string, s]));
  type Sub = { organization_id: string; plan_key: string; status: string; billing_cycle: string; price_cents: number | null; discount_percent?: number | null; discount_left?: number | null; trial_ends_at: string | null; current_period_end: string | null; grace_until: string | null };
  const subBy = new Map<string, Sub>(((subs ?? []) as Sub[]).map((s) => [s.organization_id, s]));
  const planPrice = new Map<string, number>((plans ?? []).map((p) => [p.key as string, Number(p.price_cents)]));
  const nameOf = new Map((settings ?? []).map((s) => [s.organization_id as string, s.company_name as string]));

  const all = orgs ?? [];
  const counts = { total: all.length, trial: 0, paying: 0, courtesy: 0, late: 0 };
  let mrr = 0;
  for (const o of all) {
    const s = subBy.get(o.id);
    if (!s) continue;
    if (s.status === 'trialing') counts.trial++;
    if (s.status === 'courtesy') counts.courtesy++;
    if (s.status === 'past_due') counts.late++;
    if (s.status === 'active') {
      counts.paying++;
      // Vale o valor contratado; anual entra dividido por 12.
      const yearly = s.billing_cycle === 'yearly';
      const value = s.price_cents ? s.price_cents / (yearly ? 12 : 1) : planPrice.get(s.plan_key) ?? 0;
      mrr += (s.discount_left ?? 0) > 0 ? (value * (100 - (s.discount_percent ?? 0))) / 100 : value;
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Painel do dono</h1>
            <p className="text-xs text-gray-500">{PRODUCT_NAME} — todas as instituições</p>
          </div>
          <div className="flex gap-4 text-sm"><Link href="/dono/chamados" className="font-medium text-brand-dark underline">Chamados</Link><Link href="/dono/planos" className="font-medium text-brand-dark underline">Planos e preços</Link><Link href="/dono/cupons" className="font-medium text-brand-dark underline">Cupons</Link><Link href="/dashboard" className="text-gray-600 underline">Voltar ao sistema</Link></div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[
            ['Instituições', counts.total],
            ['Em teste', counts.trial],
            ['Pagantes', counts.paying],
            ['Em atraso', counts.late],
            ['Cortesias', counts.courtesy],
          ].map(([k, v]) => (
            <div key={String(k)} className="rounded-xl border border-gray-200 bg-white p-3">
              <p className="text-xs text-gray-500">{k}</p>
              <p className="text-xl font-semibold tabular-nums text-gray-900">{v}</p>
            </div>
          ))}
        </div>
        <p className="text-xs text-gray-500">Receita mensal prevista das assinaturas ativas: <strong>{money(mrr)}</strong></p>

        {(inactive ?? []).length > 0 && (
          <section id="exclusao">
            <h2 className="mb-2 text-sm font-bold text-gray-900">Sem assinatura: exclusão após 90 dias</h2>
            <div className="rounded-2xl border border-gray-200 bg-white p-3 text-xs text-gray-600">
              {(inactive ?? []).map((o) => {
                const ready = canDelete(o, today);
                return (
                  <div key={o.id} className="border-b border-gray-100 py-2 last:border-0">
                    <p className="font-medium text-gray-900">{nameOf.get(o.id) ?? o.slug}</p>
                    <p>
                      Em consulta desde {brDate(o.inactive_since as string)} ·{' '}
                      {ready ? <b className="text-status-danger">pode excluir</b> : `exclusão a partir de ${brDate(deletionDate(o.inactive_since as string, o.retention_final_at))}`}
                      {' · '}
                      {['nenhum aviso enviado', '1º aviso enviado', 'aviso de 30 dias enviado', 'aviso final enviado'][o.retention_stage]}
                    </p>
                    {ready && <PurgeForm id={o.id} slug={o.slug} />}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        <div className="space-y-3">
          {all.map((o) => {
            const s = settings?.find((x) => x.organization_id === o.id);
            const sub = subBy.get(o.id);
            return (
              <details key={o.id} className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
                <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 p-4">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-gray-900">{s?.company_name ?? '(sem nome)'}</p>
                    <p className="text-xs text-gray-500">
                      {s?.cnpj ?? 'sem CNPJ'} · {o.slug}{o.custom_domain ? ` · ${o.custom_domain}` : ''} · criada em {fmt(o.created_at)}
                    </p>
                  </div>
                  <div className="text-right text-xs text-gray-600">
                    <p className="font-medium">
                      {sub ? `${(plans ?? []).find((p) => p.key === sub.plan_key)?.name ?? sub.plan_key} — ${STATUS_LABEL[sub.status as SubscriptionStatus]}` : 'sem assinatura'}
                    </p>
                    <p>{users.get(o.id) ?? 0} usuários · {projs.get(o.id) ?? 0} projetos
                      {sub?.status === 'trialing' && ` · teste até ${fmt(sub.trial_ends_at)}`}
                      {sub?.status === 'active' && ` · ${sub.billing_cycle === 'yearly' ? 'anual' : 'mensal'} · pago até ${fmt(sub.current_period_end)}`}</p>
                  </div>
                </summary>
                {sub && (
                  <OrgControls
                    org={{
                      id: o.id, slug: o.slug, custom_domain: o.custom_domain,
                      plan_key: sub.plan_key, status: sub.status,
                      trial_ends_at: sub.trial_ends_at, current_period_end: sub.current_period_end, grace_until: sub.grace_until,
                      plans: (plans ?? []).map((p) => ({ key: p.key, name: p.name })),
                    }}
                  />
                )}
              </details>
            );
          })}
        </div>

        <section>
          <h2 className="mb-2 text-sm font-bold text-gray-900">Interessados (landing page)</h2>
          <div className="rounded-2xl border border-gray-200 bg-white p-3 text-xs text-gray-600">
            {(leads ?? []).length === 0 && <p>Nenhum pedido ainda.</p>}
            {(leads ?? []).map((l) => (
              <div key={l.id} className="border-b border-gray-100 py-2 last:border-0">
                <p className="font-medium text-gray-900">
                  {l.name}{l.institution ? ` — ${l.institution}` : ''} <span className="font-normal text-gray-500">({fmt(l.created_at)})</span>
                </p>
                <p>
                  <a href={`mailto:${l.email}`} className="underline">{l.email}</a>
                  {l.phone ? ` · ${l.phone}` : ''}
                </p>
                {l.message && <p className="mt-0.5 whitespace-pre-wrap text-gray-500">{l.message}</p>}
              </div>
            ))}
          </div>
        </section>

        <section>
          <h2 className="mb-2 text-sm font-bold text-gray-900">Últimas alterações feitas por você</h2>
          <div className="rounded-2xl border border-gray-200 bg-white p-3 text-xs text-gray-600">
            {(actions ?? []).length === 0 && <p>Nenhuma ainda.</p>}
            {(actions ?? []).map((a) => (
              <p key={a.id} className="border-b border-gray-100 py-1 last:border-0">
                {new Date(a.created_at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })} — {a.action === 'exclusao' ? 'exclusão de dados' : a.action === 'assinatura' ? 'assinatura' : 'endereço'} de{' '}
                {a.organization_id ? nameOf.get(a.organization_id) ?? 'instituição' : (a.details as { name?: string } | null)?.name ?? 'instituição removida'}
              </p>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
