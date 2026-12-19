'use client';

import Link from 'next/link';
import { useState, useEffect, useTransition } from 'react';
import { X } from 'lucide-react';
import { dismissPendency, type Pendency } from '@/lib/actions/pendencias';

const SEVERITY_CONFIG = {
  urgente: { label: 'Urgente', bg: 'bg-status-danger/10', text: 'text-status-danger' },
  atencao: { label: 'Atenção', bg: 'bg-status-warn/10', text: 'text-status-warn' },
  info: { label: 'Informativo', bg: 'bg-status-info/10', text: 'text-status-info' },
} as const;

export function PendencyList({
  pendencies,
  emptyMessage = 'Nenhuma pendência encontrada. Tudo em dia! 🎉',
  showProjectCode = false,
  dismissible = false,
  readOnly = false,
}: {
  pendencies: Pendency[];
  emptyMessage?: string;
  showProjectCode?: boolean;
  dismissible?: boolean;
  readOnly?: boolean;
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
    return <p className="text-sm text-gray-400">{emptyMessage}</p>;
  }

  return (
    <div className="space-y-2">
      {items.map((p) => {
        const config = SEVERITY_CONFIG[p.severity];
        return (
          <div
            key={`${p.projectId}-${p.id}`}
            className={`flex items-center justify-between gap-2 rounded-xl px-4 py-3 text-sm ${config.bg}`}
          >
            {showProjectCode && p.projectId ? (
              <Link href={`/projetos/${p.projectId}`} className="flex-1 text-gray-800 hover:underline">
                {p.projectCode && <strong className="mr-1.5">{p.projectCode}</strong>}
                {p.description}
              </Link>
            ) : (
              <span className="flex-1 text-gray-800">{p.description}</span>
            )}
            <span className={`whitespace-nowrap rounded-full bg-white px-2 py-0.5 text-xs font-medium ${config.text}`}>
              {config.label}
            </span>
            {dismissible && !readOnly && (
              <button
                type="button"
                disabled={isPending}
                onClick={() => handleDismiss(p)}
                className="shrink-0 text-gray-400 hover:text-status-danger disabled:opacity-50"
                title="Dispensar este aviso — some daqui pra frente, mas o mesmo tipo de aviso continua valendo para outros itens" aria-label="Dispensar este aviso — some daqui pra frente, mas o mesmo tipo de aviso continua valendo para outros itens">
                <X size={14} />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
