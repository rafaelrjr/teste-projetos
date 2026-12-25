'use client';

import { useActionState, useEffect, useState, useTransition } from 'react';
import { CurrencyInput } from '@/components/ui/currency-input';
import { Trash2 } from 'lucide-react';
import { saveDisbursement, setDisbursementReceived, deleteDisbursement, type PlanFormState } from '@/lib/actions/plano';
import { MONTHS } from '@/lib/utils/metas';
import type { ProjectDisbursement } from '@/lib/types/projeto';

const inputCls = 'w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-brand focus:outline-none';
const money = (v: number) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export function DisbursementSection({ projectId, items, readOnly }: { projectId: string; items: ProjectDisbursement[]; readOnly: boolean }) {
  const [state, action, pending] = useActionState<PlanFormState, FormData>(saveDisbursement, {});
  const [busy, start] = useTransition();
  const [grantor, setGrantor] = useState('');
  const [counterpart, setCounterpart] = useState('');
  useEffect(() => {
    if (state.message) {
      setGrantor('');
      setCounterpart('');
    }
  }, [state]);
  const sorted = items.slice().sort((a, b) => a.year * 12 + a.month - (b.year * 12 + b.month));
  const total = sorted.reduce((s, d) => s + Number(d.value_grantor), 0);
  const year = new Date().getFullYear();

  return (
    <div className="space-y-3">
      {sorted.length === 0 ? (
        <p className="rounded-lg border border-dashed border-gray-300 p-4 text-sm text-gray-500">Nenhuma parcela cadastrada. Informe quando cada repasse está previsto.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
          <table className="table-cards w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
                <th className="px-3 py-2">Mês</th><th className="px-3 py-2 text-right">Repasse</th><th className="px-3 py-2 text-right">Contrapartida</th><th className="px-3 py-2">Recebido</th><th />
              </tr>
            </thead>
            <tbody>
              {sorted.map((d) => (
                <tr key={d.id} className="border-b border-gray-100">
                  <td data-primary className="px-3 py-2 capitalize">{MONTHS[d.month - 1]}/{d.year}</td>
                  <td data-label="Repasse" className="px-3 py-2 text-right tabular-nums">{money(d.value_grantor)}</td>
                  <td data-label="Contrapartida" className="px-3 py-2 text-right tabular-nums">{money(d.value_counterpart)}</td>
                  <td data-label="Recebido" className="px-3 py-2">
                    <input
                      type="checkbox"
                      checked={d.received}
                      disabled={readOnly || busy}
                      onChange={(e) => start(async () => { await setDisbursementReceived(d.id, projectId, e.target.checked); })}
                      aria-label={`Parcela de ${MONTHS[d.month - 1]}/${d.year} recebida`}
                    />
                  </td>
                  <td data-actions className="px-3 py-2 text-right">
                    {!readOnly && (
                      <button type="button" disabled={busy} aria-label="Excluir parcela" onClick={() => start(async () => { await deleteDisbursement(d.id, projectId); })} className="rounded p-1 text-gray-500 hover:bg-gray-100"><Trash2 size={14} /></button>
                    )}
                  </td>
                </tr>
              ))}
              <tr className="font-semibold"><td data-label="Total dos repasses" className="px-3 py-2 text-right tabular-nums md:hidden">{money(total)}</td><td className="hidden px-3 py-2 md:table-cell">Total dos repasses</td><td className="hidden px-3 py-2 text-right tabular-nums md:table-cell">{money(total)}</td><td colSpan={3} className="hidden md:table-cell" /></tr>
            </tbody>
          </table>
        </div>
      )}
      {!readOnly && (
        <form action={action} className="grid grid-cols-2 items-end gap-3 sm:grid-cols-5">
          <input type="hidden" name="project_id" value={projectId} />
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">Mês</label>
            <select name="month" className={inputCls} defaultValue={new Date().getMonth() + 1}>
              {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">Ano</label>
            <input name="year" type="number" defaultValue={year} className={inputCls} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">Repasse (R$)</label>
            <CurrencyInput name="value_grantor" value={grantor} onChange={setGrantor} required className={inputCls} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">Contrapartida (R$)</label>
            <CurrencyInput name="value_counterpart" value={counterpart} onChange={setCounterpart} className={inputCls} />
          </div>
          <button type="submit" disabled={pending} className="rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">
            {pending ? 'Salvando...' : 'Adicionar parcela'}
          </button>
        </form>
      )}
      {(state.error || state.errors) && <p className="text-sm text-status-danger">{state.error ?? 'Confira os valores informados.'}</p>}
    </div>
  );
}
