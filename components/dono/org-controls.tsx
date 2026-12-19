'use client';

import { useActionState } from 'react';
import { updateOrganizationAddress, updateSubscriptionByOwner, type OwnerState } from '@/lib/actions/dono';

type Plan = { key: string; name: string };
const STATUS: [string, string][] = [
  ['trialing', 'Em teste grátis'],
  ['active', 'Ativa (paga)'],
  ['past_due', 'Pagamento em atraso'],
  ['canceled', 'Cancelada'],
  ['courtesy', 'Cortesia'],
];

function Msg({ s }: { s: OwnerState }) {
  if (s.error) return <p className="text-xs text-status-danger">{s.error}</p>;
  if (s.message) return <p className="text-xs text-green-700">{s.message}</p>;
  return null;
}

const dateInput = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }) : '');

export function OrgControls({
  org,
}: {
  org: {
    id: string;
    slug: string;
    custom_domain: string | null;
    plan_key: string;
    status: string;
    trial_ends_at: string | null;
    current_period_end: string | null;
    grace_until: string | null;
    plans: Plan[];
  };
}) {
  const [subState, subAction, subPending] = useActionState<OwnerState, FormData>(updateSubscriptionByOwner, {});
  const [addrState, addrAction, addrPending] = useActionState<OwnerState, FormData>(updateOrganizationAddress, {});
  const input = 'w-full rounded-md border border-gray-300 px-2 py-1 text-xs';

  return (
    <div className="grid gap-4 border-t border-gray-100 bg-gray-50 p-4 md:grid-cols-2">
      <form action={subAction} className="space-y-2">
        <input type="hidden" name="organization_id" value={org.id} />
        <p className="text-xs font-semibold text-gray-700">Assinatura</p>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs text-gray-600">Plano
            <select name="plan_key" defaultValue={org.plan_key} className={input}>
              {org.plans.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
            </select>
          </label>
          <label className="text-xs text-gray-600">Situação
            <select name="status" defaultValue={org.status} className={input}>
              {STATUS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label className="text-xs text-gray-600">Teste até
            <input type="date" name="trial_ends" defaultValue={dateInput(org.trial_ends_at)} className={input} />
          </label>
          <label className="text-xs text-gray-600">Pago até
            <input type="date" name="period_end" defaultValue={dateInput(org.current_period_end)} className={input} />
          </label>
          <label className="col-span-2 text-xs text-gray-600">Carência até (em atraso)
            <input type="date" name="grace_until" defaultValue={dateInput(org.grace_until)} className={input} />
          </label>
        </div>
        <button disabled={subPending} className="rounded-md bg-brand px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50">
          {subPending ? 'Salvando...' : 'Salvar assinatura'}
        </button>
        <Msg s={subState} />
      </form>

      <form action={addrAction} className="space-y-2">
        <input type="hidden" name="organization_id" value={org.id} />
        <p className="text-xs font-semibold text-gray-700">Endereço de acesso</p>
        <label className="block text-xs text-gray-600">Subdomínio (slug)
          <input name="slug" defaultValue={org.slug} className={input} />
        </label>
        <label className="block text-xs text-gray-600">Domínio próprio (opcional)
          <input name="custom_domain" defaultValue={org.custom_domain ?? ''} placeholder="projetos.cliente.org.br" className={input} />
        </label>
        <button disabled={addrPending} className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 disabled:opacity-50">
          {addrPending ? 'Salvando...' : 'Salvar endereço'}
        </button>
        <Msg s={addrState} />
        <p className="text-[11px] text-gray-400">Trocar o slug muda o subdomínio da instituição imediatamente.</p>
      </form>
    </div>
  );
}
