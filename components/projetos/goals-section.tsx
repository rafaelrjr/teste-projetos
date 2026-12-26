'use client';

import { useActionState, useEffect, useRef, useState, useTransition } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { saveGoal, updateGoalProgress, deleteGoal, type PlanFormState } from '@/lib/actions/plano';
import { enqueueOffline } from '@/lib/offline/queue';
import { GOAL_STATUS, GOAL_STATUS_KEYS, goalPercent } from '@/lib/utils/metas';
import type { ProjectGoal } from '@/lib/types/projeto';

const inputCls = 'w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-brand focus:outline-none';
const num = (v: number) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
const dt = (d: string | null) => (d ? new Date(d + 'T00:00:00').toLocaleDateString('pt-BR') : '—');

export function GoalsSection({ projectId, goals, readOnly }: { projectId: string; goals: ProjectGoal[]; readOnly: boolean }) {
  const [editing, setEditing] = useState<ProjectGoal | 'new' | null>(null);
  const sorted = goals.slice().sort((a, b) => a.number - b.number);
  const nextNumber = sorted.length ? Math.max(...sorted.map((g) => g.number)) + 1 : 1;

  return (
    <div className="space-y-3">
      {sorted.length === 0 && <p className="rounded-lg border border-dashed border-gray-300 p-4 text-sm text-gray-500">Nenhuma meta cadastrada. Cadastre as metas do plano de trabalho para acompanhar a execução e preencher os portais.</p>}
      {sorted.map((g) => (
        <GoalCard key={g.id} goal={g} projectId={projectId} readOnly={readOnly} onEdit={() => setEditing(g)} />
      ))}
      {!readOnly && !editing && (
        <button type="button" onClick={() => setEditing('new')} className="rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
          Adicionar meta
        </button>
      )}
      {editing && (
        <GoalForm
          key={editing === 'new' ? 'new' : editing.id}
          projectId={projectId}
          goal={editing === 'new' ? null : editing}
          defaultNumber={nextNumber}
          onDone={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function GoalCard({ goal: g, projectId, readOnly, onEdit }: { goal: ProjectGoal; projectId: string; readOnly: boolean; onEdit: () => void }) {
  const [pending, start] = useTransition();
  const [qty, setQty] = useState(String(g.quantity_achieved).replace('.', ','));
  const [status, setStatus] = useState(g.status);
  const [notes, setNotes] = useState(g.result_notes ?? '');
  const [msg, setMsg] = useState<string | null>(null);
  const pct = goalPercent(g);

  function save() {
    setMsg(null);
    start(async () => {
      const quantityAchieved = Number(qty.replace(/\./g, '').replace(',', '.')) || 0;
      const saveOffline = async () => {
        const fd = new FormData();
        fd.set('goalId', g.id);
        fd.set('projectId', projectId);
        fd.set('quantityAchieved', String(quantityAchieved));
        fd.set('status', status);
        fd.set('resultNotes', notes);
        await enqueueOffline('meta', projectId, `Meta ${g.number}`, fd);
        setMsg('Sem sinal: salvo neste aparelho e enviado quando a conexão voltar.');
      };
      if (!navigator.onLine) return saveOffline();
      try {
        const r = await updateGoalProgress({ goalId: g.id, projectId, quantityAchieved, status, resultNotes: notes });
        setMsg(r.error ?? 'Salvo.');
      } catch {
        if (!navigator.onLine) return saveOffline();
        setMsg('Falha de conexão. Tente de novo.');
      }
    });
  }

  function remove() {
    if (!window.confirm(`Excluir a meta ${g.number}?`)) return;
    start(async () => {
      const r = await deleteGoal(g.id, projectId);
      if (r.error) setMsg(r.error);
    });
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-gray-900">Meta {g.number}: {g.description}</p>
          <p className="mt-0.5 text-xs text-gray-500">
            {g.physical_indicator ? `Indicador: ${g.physical_indicator} · ` : ''}
            Previsto: {num(g.quantity_planned)}{g.unit ? ` ${g.unit}` : ''} · {dt(g.start_date)} a {dt(g.end_date)}
          </p>
          {g.verification_means && <p className="mt-0.5 text-xs text-gray-500">Meio de verificação: {g.verification_means}</p>}
        </div>
        {!readOnly && (
          <div className="flex shrink-0 gap-1">
            <button type="button" onClick={onEdit} aria-label={`Editar meta ${g.number}`} className="rounded p-1.5 text-gray-500 hover:bg-gray-100"><Pencil size={14} /></button>
            <button type="button" onClick={remove} disabled={pending} aria-label={`Excluir meta ${g.number}`} className="rounded p-1.5 text-gray-500 hover:bg-gray-100"><Trash2 size={14} /></button>
          </div>
        )}
      </div>

      <div className="mt-3">
        <div className="flex items-center justify-between text-xs text-gray-500">
          <span>Realizado: {num(g.quantity_achieved)} de {num(g.quantity_planned)}</span>
          <span className="tabular-nums">{pct}%</span>
        </div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-100">
          <div className="h-full rounded-full bg-brand" style={{ width: `${Math.min(100, pct)}%` }} />
        </div>
      </div>

      {!readOnly && (
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">Quantidade realizada</label>
            <input value={qty} onChange={(e) => setQty(e.target.value)} inputMode="decimal" className={inputCls} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">Situação</label>
            <select value={status} onChange={(e) => setStatus(e.target.value as ProjectGoal['status'])} className={inputCls}>
              {GOAL_STATUS_KEYS.map((k) => <option key={k} value={k}>{GOAL_STATUS[k]}</option>)}
            </select>
          </div>
          <div className="sm:col-span-3">
            <label className="mb-1 block text-xs font-medium text-gray-600">Resultado alcançado (aparece na prestação de contas)</label>
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className={inputCls} />
          </div>
          <div className="sm:col-span-3 flex items-center gap-3">
            <button type="button" onClick={save} disabled={pending} className="rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-50">
              {pending ? 'Salvando...' : 'Salvar andamento'}
            </button>
            {msg && <span className="text-xs text-gray-500">{msg}</span>}
          </div>
        </div>
      )}
      {readOnly && (
        <p className="mt-2 text-xs text-gray-600">Situação: {GOAL_STATUS[g.status]}{g.result_notes ? ` — ${g.result_notes}` : ''}</p>
      )}
    </div>
  );
}

function GoalForm({ projectId, goal, defaultNumber, onDone }: { projectId: string; goal: ProjectGoal | null; defaultNumber: number; onDone: () => void }) {
  const [state, action, pending] = useActionState<PlanFormState, FormData>(saveGoal, {});
  const done = useRef(false);
  useEffect(() => {
    if (state.message && !done.current) {
      done.current = true;
      onDone();
    }
  }, [state.message, onDone]);
  const err = (k: string) => state.errors?.[k]?.[0];

  return (
    <form action={action} className="space-y-3 rounded-lg border border-brand/40 bg-brand-50/30 p-4">
      <input type="hidden" name="project_id" value={projectId} />
      {goal && <input type="hidden" name="goal_id" value={goal.id} />}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Número</label>
          <input name="number" type="number" min={1} defaultValue={goal?.number ?? defaultNumber} className={inputCls} />
        </div>
        <div className="sm:col-span-3">
          <label className="mb-1 block text-xs font-medium text-gray-600">Descrição da meta</label>
          <input name="description" defaultValue={goal?.description} required className={inputCls} />
          {err('description') && <p className="mt-1 text-xs text-status-danger">{err('description')}</p>}
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-medium text-gray-600">Indicador físico</label>
          <input name="physical_indicator" defaultValue={goal?.physical_indicator ?? ''} placeholder="Ex.: número de oficinas realizadas" className={inputCls} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Quantidade prevista</label>
          <input name="quantity_planned" inputMode="decimal" defaultValue={goal ? String(goal.quantity_planned).replace('.', ',') : ''} required className={inputCls} />
          {err('quantity_planned') && <p className="mt-1 text-xs text-status-danger">{err('quantity_planned')}</p>}
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Unidade</label>
          <input name="unit" defaultValue={goal?.unit ?? ''} placeholder="Ex.: oficinas, unidades" className={inputCls} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Início</label>
          <input name="start_date" type="date" defaultValue={goal?.start_date ?? ''} className={inputCls} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Término</label>
          <input name="end_date" type="date" defaultValue={goal?.end_date ?? ''} className={inputCls} />
          {err('end_date') && <p className="mt-1 text-xs text-status-danger">{err('end_date')}</p>}
        </div>
        <div className="sm:col-span-4">
          <label className="mb-1 block text-xs font-medium text-gray-600">Como a meta será executada</label>
          <textarea name="execution_description" rows={2} defaultValue={goal?.execution_description ?? ''} className={inputCls} />
        </div>
        <div className="sm:col-span-4">
          <label className="mb-1 block text-xs font-medium text-gray-600">Meio de verificação / monitoramento</label>
          <input name="verification_means" defaultValue={goal?.verification_means ?? ''} placeholder="Ex.: lista de presença, fotos, notas fiscais" className={inputCls} />
        </div>
      </div>
      {state.error && <p className="text-sm text-status-danger">{state.error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className="rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-50">
          {pending ? 'Salvando...' : goal ? 'Salvar meta' : 'Adicionar meta'}
        </button>
        <button type="button" onClick={onDone} className="rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50">Cancelar</button>
      </div>
    </form>
  );
}
