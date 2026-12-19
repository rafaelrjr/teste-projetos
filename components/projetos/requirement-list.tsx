'use client';

import { useState, useEffect, useTransition } from 'react';
import { Trash2 } from 'lucide-react';
import { updateRequirementStatus, deleteRequirement } from '@/lib/actions/requisitos';
import type { ProjectRequirement } from '@/lib/types/projeto';

const STATUS_CONFIG: Record<string, { label: string; bg: string; text: string }> = {
  atendido: { label: 'Atendido', bg: 'bg-status-ok/10', text: 'text-status-ok' },
  pendente: { label: 'Pendente', bg: 'bg-status-danger/10', text: 'text-status-danger' },
  nao_aplicavel: { label: 'Não aplicável', bg: 'bg-gray-100', text: 'text-gray-500' },
};

const STATUS_CYCLE: Record<string, 'atendido' | 'pendente' | 'nao_aplicavel'> = {
  pendente: 'atendido',
  atendido: 'nao_aplicavel',
  nao_aplicavel: 'pendente',
};

export function RequirementList({
  requirements,
  projectId,
  readOnly = false,
}: {
  requirements: ProjectRequirement[];
  projectId: string;
  readOnly?: boolean;
}) {
  const [items, setItems] = useState(requirements);
  useEffect(() => setItems(requirements), [requirements]);
  const [isPending, startTransition] = useTransition();

  function handleCycleStatus(req: ProjectRequirement) {
    const nextStatus = STATUS_CYCLE[req.status];
    startTransition(async () => {
      const result = await updateRequirementStatus(req.id, projectId, nextStatus);
      if (result.error) {
        alert(result.error);
      } else {
        setItems((prev) => prev.map((r) => (r.id === req.id ? { ...r, status: nextStatus } : r)));
      }
    });
  }

  function handleDelete(req: ProjectRequirement) {
    if (!confirm('Remover este requisito?')) return;
    startTransition(async () => {
      const result = await deleteRequirement(req.id, projectId);
      if (result.error) {
        alert(result.error);
      } else {
        setItems((prev) => prev.filter((r) => r.id !== req.id));
      }
    });
  }

  if (items.length === 0) {
    return (
      <p className="text-sm text-gray-400">
        Nenhuma regra cadastrada ainda. Cadastre manualmente ou use a análise por IA abaixo.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {items.map((req) => {
        const config = STATUS_CONFIG[req.status];
        return (
          <div
            key={req.id}
            className="flex items-start justify-between gap-3 rounded-lg border border-gray-200 bg-white p-3 text-sm"
          >
            <div>
              <p className="text-gray-800">{req.description}</p>
              {req.source_reference && (
                <p className="mt-0.5 text-xs text-gray-400">Fonte: {req.source_reference}</p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {readOnly ? (
                <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${config.bg} ${config.text}`}>
                  {config.label}
                </span>
              ) : (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleCycleStatus(req)}
                  title="Clique para alternar o status"
                  className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${config.bg} ${config.text} disabled:opacity-50`} aria-label="Clique para alternar o status">
                  {config.label}
                </button>
              )}
              {!readOnly && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleDelete(req)}
                  className="text-gray-400 hover:text-status-danger disabled:opacity-50"
                  title="Remover" aria-label="Remover">
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
