'use client';

import { useState, useTransition } from 'react';
import { ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import { restorePendency } from '@/lib/actions/pendencias';
import type { BudgetItem } from '@/lib/types/projeto';

type DismissedEntry = { id: string; pendency_key: string; dismissed_at: string };

function describeKey(key: string, budgetItems: BudgetItem[]): string {
  if (key === 'vigencia') return 'Vigência do projeto';
  if (key === 'extrato') return 'Nenhum extrato bancário anexado';
  if (key.startsWith('foto-')) {
    const itemId = key.replace('foto-', '');
    const item = budgetItems.find((b) => b.id === itemId);
    return `Foto de comprovação — ${item?.item_name ?? 'item removido'}`;
  }
  if (key.startsWith('pag-')) return 'Pagamento pendente de uma nota fiscal';
  if (key.startsWith('cert-')) return 'Certidão de fornecedor vencendo';
  if (key.startsWith('req-')) return 'Requisito do edital pendente';
  return key;
}

function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString('pt-BR');
}

export function DismissedPendencies({
  dismissed,
  budgetItems,
  projectId,
  readOnly = false,
}: {
  dismissed: DismissedEntry[];
  budgetItems: BudgetItem[];
  projectId: string;
  readOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(dismissed);
  const [isPending, startTransition] = useTransition();

  if (items.length === 0) return null;

  function handleRestore(entryId: string) {
    startTransition(async () => {
      const result = await restorePendency(entryId, projectId);
      if (result.error) {
        alert(result.error);
        return;
      }
      setItems((prev) => prev.filter((e) => e.id !== entryId));
    });
  }

  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex items-center gap-1 text-xs text-gray-400 hover:text-gray-600"
      >
        {open ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
        {items.length} aviso(s) dispensado(s)
      </button>

      {open && (
        <div className="mt-2 space-y-1.5">
          {items.map((entry) => (
            <div key={entry.id} className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-1.5 text-xs">
              <span className="text-gray-600">
                {describeKey(entry.pendency_key, budgetItems)}
                <span className="ml-1.5 text-gray-400">· dispensado em {formatDate(entry.dismissed_at)}</span>
              </span>
              {!readOnly && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleRestore(entry.id)}
                  className="flex items-center gap-1 text-brand hover:underline disabled:opacity-50"
                  title="Voltar a mostrar este aviso, se a condição ainda for válida" aria-label="Voltar a mostrar este aviso, se a condição ainda for válida">
                  <RotateCcw size={11} />
                  Restaurar
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
