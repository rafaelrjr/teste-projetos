'use client';

import { useActionState, useEffect, useRef, useState, useTransition } from 'react';
import { Download, Plus, Trash2, X } from 'lucide-react';
import { addYieldEntry, deleteYieldEntry, type YieldFormState } from '@/lib/actions/rendimentos';
import { getStatementFileUrl } from '@/lib/actions/bancario';
import { CurrencyInput } from '@/components/ui/currency-input';
import { summarizeYields, yieldLabel, type YieldEntry } from '@/lib/utils/yields';

const money = (v: number | string) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const date = (s: string) => new Date(s + 'T00:00:00').toLocaleDateString('pt-BR');
const input = 'mt-1 block w-full min-w-0 rounded-md border border-gray-300 bg-white px-3 py-2 text-base sm:text-sm';

export function YieldsSection({ entries, projectId, readOnly = false }: { entries: YieldEntry[]; projectId: string; readOnly?: boolean }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<'rendimento' | 'devolucao'>('rendimento');
  const [amount, setAmount] = useState('');
  const [removing, startRemove] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, saving] = useActionState<YieldFormState, FormData>(addYieldEntry, {});
  const total = summarizeYields(entries);

  useEffect(() => {
    if (state.message) {
      formRef.current?.reset();
      setAmount('');
      setOpen(false);
    }
  }, [state]);

  function remove(id: string) {
    if (!confirm('Remover este lançamento?')) return;
    startRemove(async () => {
      const r = await deleteYieldEntry(id, projectId);
      if (r.error) alert(r.error);
    });
  }

  async function openFile(path: string) {
    const url = await getStatementFileUrl(path);
    if (url) window.location.assign(url);
    else alert('Não foi possível abrir o arquivo.');
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {[
          ['Rendeu', money(total.earned), 'text-gray-900'],
          ['Rendimento devolvido', money(total.returnedYield), 'text-gray-900'],
          ['Falta devolver', money(total.pending), total.pending > 0 ? 'text-amber-700' : 'text-green-700'],
        ].map(([label, value, color]) => (
          <div key={label} className="rounded-xl border border-gray-200 bg-white p-3">
            <p className="text-xs text-gray-500">{label}</p>
            <p className={`text-lg font-semibold ${color}`}>{value}</p>
          </div>
        ))}
      </div>
      {total.returnedBalance > 0 && <p className="text-xs text-gray-500">Saldo não utilizado devolvido: {money(total.returnedBalance)}</p>}

      {entries.length === 0 && <p className="text-sm text-gray-500">Nenhum rendimento ou devolução lançado.</p>}
      {entries.length > 0 && (
        <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white">
          {entries.map((e) => (
            <li key={e.id} className="flex items-center gap-3 p-3 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-medium text-gray-900">{yieldLabel(e)}</p>
                <p className="text-xs text-gray-500">{date(e.movement_date)}{e.description ? ` · ${e.description}` : ''}</p>
              </div>
              <p className="whitespace-nowrap font-semibold text-gray-900">{money(e.amount)}</p>
              {e.file_path && (
                <button type="button" onClick={() => openFile(e.file_path!)} aria-label="Abrir comprovante" className="p-1 text-gray-500">
                  <Download size={16} />
                </button>
              )}
              {!readOnly && (
                <button type="button" disabled={removing} onClick={() => remove(e.id)} aria-label="Remover" className="p-1 text-gray-400">
                  <Trash2 size={16} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {!readOnly && !open && (
        <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 rounded-md bg-brand px-3 py-2 text-sm font-medium text-white">
          <Plus size={16} /> Lançar rendimento ou devolução
        </button>
      )}
      {!readOnly && open && (
        <form ref={formRef} action={action} className="space-y-3 rounded-xl border border-gray-200 bg-white p-4 text-sm text-gray-700">
          <div className="flex items-center justify-between">
            <p className="font-semibold text-gray-900">Novo lançamento</p>
            <button type="button" onClick={() => setOpen(false)} aria-label="Fechar" className="p-1 text-gray-400"><X size={16} /></button>
          </div>
          <input type="hidden" name="project_id" value={projectId} />
          <label className="block">O que é
            <select name="kind" value={kind} onChange={(ev) => setKind(ev.target.value as 'rendimento' | 'devolucao')} className={input}>
              <option value="rendimento">Rendimento da aplicação</option>
              <option value="devolucao">Devolução ao financiador</option>
            </select>
          </label>
          {kind === 'devolucao' && (
            <label className="block">Devolução de
              <select name="origin" className={input}>
                <option value="rendimento">Rendimentos</option>
                <option value="saldo">Saldo não utilizado do projeto</option>
              </select>
            </label>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">{kind === 'rendimento' ? 'Data (ex.: último dia do mês)' : 'Data da transferência'}
              <input type="date" name="movement_date" required className={input} />
            </label>
            <label className="block">Valor
              <CurrencyInput name="amount" value={amount} onChange={setAmount} required className={input} />
            </label>
          </div>
          <label className="block">Observação (opcional)
            <input name="description" maxLength={300} className={input} />
          </label>
          <label className="block">{kind === 'rendimento' ? 'Extrato (opcional)' : 'Comprovante da transferência'}
            <input type="file" name="file" accept="application/pdf,image/*" required={kind === 'devolucao'} className="mt-1 block w-full text-sm" />
          </label>
          <button disabled={saving} className="rounded-md bg-brand px-4 py-2 font-medium text-white disabled:opacity-50">
            {saving ? 'Salvando...' : 'Salvar'}
          </button>
          {state.error && <p role="alert" className="text-status-danger">{state.error}</p>}
        </form>
      )}
    </div>
  );
}
