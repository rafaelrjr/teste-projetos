'use client';

import { useState, useTransition } from 'react';
import { saveSigefExtras } from '@/lib/actions/sigef-campos';
import { EXPENSE_TYPES, RESOURCE_SOURCES, type SigefExtras } from '@/lib/utils/sigef-campos';

const input = 'mt-1 block w-full min-w-0 rounded-md border border-gray-300 bg-white px-3 py-2 text-base sm:text-sm';
const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const show = (v: number | null) => (v === null || v === undefined ? '' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2 }));
// "1.234,56" ou "1234,56" viram 1234.56; vazio vira nulo.
function parse(v: string): number | null {
  const s = v.trim();
  if (!s) return null;
  return Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s);
}

export function SigefExtrasForm({ projectId, data, canEdit }: { projectId: string; data: SigefExtras; canEdit: boolean }) {
  const [financial, setFinancial] = useState(show(data.project.counterpart_financial));
  const [goods, setGoods] = useState(show(data.project.counterpart_goods));
  const [items, setItems] = useState(data.items);
  const [goals, setGoals] = useState(data.goals);
  const [all, setAll] = useState({ expense_type: '', resource_source: '' });
  const [status, setStatus] = useState<{ error?: string; message?: string }>({});
  const [saving, start] = useTransition();

  const total = Number(data.project.counterpart_value) || 0;
  const sum = (parse(financial) || 0) + (parse(goods) || 0);
  const setItem = (i: number, patch: Partial<SigefExtras['items'][number]>) => setItems((list) => list.map((x, n) => (n === i ? { ...x, ...patch } : x)));

  function applyAll(field: 'expense_type' | 'resource_source', value: string) {
    setAll((a) => ({ ...a, [field]: value }));
    if (value) setItems((list) => list.map((x) => ({ ...x, [field]: value })));
  }

  function save() {
    setStatus({});
    start(async () => {
      setStatus(await saveSigefExtras({
        project_id: projectId,
        counterpart_financial: parse(financial),
        counterpart_goods: parse(goods),
        // Itens e metas novos ou removidos desde a abertura da tela ficam para o próximo salvamento.
        items: items.map((i) => ({ id: i.id, expense_type: i.expense_type || null, resource_source: i.resource_source || null, budget_code: i.budget_code?.trim() || null })),
        goals: goals.map((g) => ({ id: g.id, steps: g.steps?.trim() || null })),
      }));
    });
  }

  const options = (list: string[]) => <><option value="">Escolher…</option>{list.map((o) => <option key={o}>{o}</option>)}</>;

  return (
    <fieldset disabled={!canEdit} className="space-y-4 text-sm text-gray-700">
      <div className="rounded-lg border border-gray-200 bg-white p-3">
        <p className="font-semibold text-gray-900">Contrapartida ({money(total)})</p>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          <label>Financeira (dinheiro)<input inputMode="decimal" value={financial} onChange={(e) => setFinancial(e.target.value)} className={input} /></label>
          <label>Bens e serviços<input inputMode="decimal" value={goods} onChange={(e) => setGoods(e.target.value)} className={input} /></label>
        </div>
        {(financial || goods) && Math.abs(sum - total) > 0.005 && (
          <p className="mt-2 text-xs text-amber-800">As duas partes somam {money(sum)}, diferente da contrapartida do projeto.</p>
        )}
      </div>

      <details className="rounded-lg border border-gray-200 bg-white p-3">
        <summary className="cursor-pointer font-semibold text-gray-900">Itens do orçamento: tipo, recurso e classificação ({items.filter((i) => i.expense_type && i.resource_source).length} de {items.length})</summary>
        {items.length === 0 && <p className="mt-2 text-xs text-gray-500">Cadastre os itens na aba Orçamento.</p>}
        {items.length > 1 && (
          <div className="mt-3 grid gap-3 rounded-md bg-gray-50 p-2 sm:grid-cols-2">
            <label>Tipo de todos os itens<select value={all.expense_type} onChange={(e) => applyAll('expense_type', e.target.value)} className={input}>{options(EXPENSE_TYPES)}</select></label>
            <label>Recurso de todos os itens<select value={all.resource_source} onChange={(e) => applyAll('resource_source', e.target.value)} className={input}>{options(RESOURCE_SOURCES)}</select></label>
          </div>
        )}
        {items.map((it, i) => (
          <div key={it.id} className="mt-3 border-t border-gray-100 pt-3">
            <p className="font-medium text-gray-900">{it.item_name}</p>
            <div className="mt-1 grid gap-3 sm:grid-cols-3">
              <label>Tipo de despesa<select value={it.expense_type ?? ''} onChange={(e) => setItem(i, { expense_type: e.target.value })} className={input}>{options(EXPENSE_TYPES)}</select></label>
              <label>Recurso<select value={it.resource_source ?? ''} onChange={(e) => setItem(i, { resource_source: e.target.value })} className={input}>{options(RESOURCE_SOURCES)}</select></label>
              <label>Classificação orçamentária<input value={it.budget_code ?? ''} onChange={(e) => setItem(i, { budget_code: e.target.value })} className={input} placeholder="Opcional" /></label>
            </div>
          </div>
        ))}
      </details>

      <details className="rounded-lg border border-gray-200 bg-white p-3">
        <summary className="cursor-pointer font-semibold text-gray-900">Etapas das metas ({goals.filter((g) => g.steps?.trim()).length} de {goals.length})</summary>
        {goals.length === 0 && <p className="mt-2 text-xs text-gray-500">Cadastre as metas acima.</p>}
        {goals.map((g, i) => (
          <label key={g.id} className="mt-3 block">Meta {g.number}: {g.description}
            <textarea rows={3} value={g.steps ?? ''} onChange={(e) => setGoals((list) => list.map((x, n) => (n === i ? { ...x, steps: e.target.value } : x)))}
              className={input} placeholder="Uma etapa por linha. Ex.: orçamentos, compra, instalação." />
          </label>
        ))}
      </details>

      {canEdit && (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={save} disabled={saving} className="rounded-md bg-brand px-4 py-2 font-medium text-white disabled:opacity-50">{saving ? 'Salvando...' : 'Salvar campos do SIGEF'}</button>
          {status.error && <span className="text-status-danger">{status.error}</span>}
          {status.message && <span className="text-green-700">{status.message}</span>}
        </div>
      )}
    </fieldset>
  );
}
