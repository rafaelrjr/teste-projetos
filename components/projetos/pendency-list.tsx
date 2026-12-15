'use client';

import Link from 'next/link';
import { useState, useEffect, useTransition } from 'react';
import { X } from 'lucide-react';
import { dismissPendency, type Pendency } from '@/lib/actions/pendencias';

// Lista simples, sem caixas coloridas: a faixa à esquerda e a palavra à direita
// indicam a gravidade, e o texto fica sempre legível.
const SEVERITY_CONFIG = {
  urgente: { label: 'Urgente', bar: 'bg-status-danger', text: 'text-status-danger' },
  atencao: { label: 'Atenção', bar: 'bg-status-warn', text: 'text-status-warn' },
  info: { label: 'Informativo', bar: 'bg-gray-300', text: 'text-gray-500' },
} as const;

export function PendencyList({
  pendencies,
  emptyMessage = 'Nenhuma pendência no momento.',
  showProjectCode = false,
  dismissible = false,
}: {
  pendencies: Pendency[];
  emptyMessage?: string;
  showProjectCode?: boolean;
  dismissible?: boolean;
}) {
  const [items, setItems] = useState(pendencies);
  useEffect(() => setItems(pendencies), [pendencies]);
  const [isPending, startTransition] = useTransition();

  function handleDismiss(p: Pendency) {
    setItems((prev) => prev.filter((x) => !(x.id === p.id && x.projectId === p.projectId)));
    startTransition(async () => {
      const result = await dismissPendency(p.projectId, p.id);
      if (result.error) {
        alert(result.error);
        setItems((prev) => [...prev, p]);
      }
    });
  }

  if (items.length === 0) {
    return <p className="text-sm text-gray-500">{emptyMessage}</p>;
  }

  return (
    <div className="divide-y divide-gray-100 overflow-hidden rounded-lg border border-gray-200 bg-white">
      {items.map((p) => {
        const config = SEVERITY_CONFIG[p.severity];
        return (
          <div
            key={`${p.projectId}-${p.id}`}
            className="flex items-center gap-3 py-2.5 pr-3 text-sm"
          >
            <span className={`w-1 self-stretch rounded-r ${config.bar}`} aria-hidden />
            {showProjectCode && p.projectId ? (
              <Link href={`/projetos/${p.projectId}`} className="flex-1 text-gray-800 hover:underline">
                {p.projectCode && <strong className="mr-1.5">{p.projectCode}</strong>}
                {p.description}
              </Link>
            ) : (
              <span className="flex-1 text-gray-800">{p.description}</span>
            )}
            <span className={`whitespace-nowrap text-xs font-medium ${config.text}`}>
              {config.label}
            </span>
            {dismissible && (
              <button
                type="button"
                disabled={isPending}
                onClick={() => handleDismiss(p)}
                className="shrink-0 text-gray-400 hover:text-status-danger disabled:opacity-50"
                title="Dispensar este aviso — some daqui pra frente, mas o mesmo tipo de aviso continua valendo para outros itens"
              >
                <X size={14} />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
