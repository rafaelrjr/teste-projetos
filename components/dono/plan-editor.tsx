'use client';

import { useActionState } from 'react';
import { updatePlanByOwner, type OwnerState } from '@/lib/actions/dono';

export type PlanEdit = {
  key: string;
  name: string;
  description: string | null;
  price_cents: number;
  price_yearly_cents: number | null;
  features: Record<string, boolean>;
  limits: { users?: number; active_projects?: number; storage_mb?: number; ai_per_month?: number; backup_min_days?: number };
  is_public: boolean;
  active: boolean;
};

const input = 'w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm';

export function PlanEditor({ plan, featureLabels }: { plan: PlanEdit; featureLabels: Record<string, string> }) {
  const [state, action, pending] = useActionState<OwnerState, FormData>(updatePlanByOwner, {});
  const l = plan.limits;
  return (
    <form action={action} className="space-y-4 border-t border-gray-100 p-4">
      <input type="hidden" name="key" value={plan.key} />
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-xs text-gray-600">Nome<input name="name" defaultValue={plan.name} className={input} required /></label>
        <label className="text-xs text-gray-600">Preço por mês (R$)<input name="price" defaultValue={(plan.price_cents / 100).toFixed(2).replace('.', ',')} inputMode="decimal" className={input} required /></label>
        <label className="text-xs text-gray-600">Preço por ano (R$) — em branco não oferece anual<input name="price_yearly" defaultValue={plan.price_yearly_cents ? (plan.price_yearly_cents / 100).toFixed(2).replace('.', ',') : ''} inputMode="decimal" className={input} /></label>
        <label className="text-xs text-gray-600 sm:col-span-3">Descrição curta<input name="description" defaultValue={plan.description ?? ''} className={input} /></label>
      </div>

      <div>
        <p className="mb-1 text-xs font-medium text-gray-700">Limites (em branco = sem limite)</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <label className="text-xs text-gray-600">Usuários<input name="l_users" type="number" min={0} defaultValue={l.users ?? ''} className={input} /></label>
          <label className="text-xs text-gray-600">Projetos ativos<input name="l_active_projects" type="number" min={0} defaultValue={l.active_projects ?? ''} className={input} /></label>
          <label className="text-xs text-gray-600">Armazenamento (GB)<input name="l_storage_gb" inputMode="decimal" defaultValue={l.storage_mb ? l.storage_mb / 1024 : ''} className={input} /></label>
          <label className="text-xs text-gray-600">Usos de IA/mês<input name="l_ai_per_month" type="number" min={0} defaultValue={l.ai_per_month ?? ''} className={input} /></label>
          <label className="text-xs text-gray-600">Backup a cada (dias)<input name="l_backup_min_days" type="number" min={1} defaultValue={l.backup_min_days ?? ''} className={input} /></label>
        </div>
      </div>

      <div>
        <p className="mb-1 text-xs font-medium text-gray-700">Recursos incluídos</p>
        <div className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
          {Object.entries(featureLabels).map(([k, label]) => (
            <label key={k} className="flex min-h-[32px] items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" name={`f_${k}`} defaultChecked={plan.features[k] === true} /> {label}
            </label>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-x-5 gap-y-1">
        <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" name="is_public" defaultChecked={plan.is_public} /> Aparece para escolha (público)</label>
        <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" name="active" defaultChecked={plan.active} /> Plano ativo</label>
      </div>

      <div className="flex items-center gap-3">
        <button disabled={pending} className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-60">{pending ? 'Salvando…' : 'Salvar plano'}</button>
        {state.error && <p className="text-xs text-status-danger">{state.error}</p>}
        {state.message && <p className="text-xs text-green-700">{state.message}</p>}
      </div>
    </form>
  );
}
