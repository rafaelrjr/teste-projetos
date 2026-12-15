'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import { PendencyList } from '@/components/projetos/pendency-list';
import type { Pendency } from '@/lib/actions/pendencias';

const PREVIEW = 6;

// Avisos do painel: mostra os mais importantes (a lista já vem ordenada por
// gravidade) e abre todos numa janela quando há mais.
export function AttentionPanel({ pendencies }: { pendencies: Pendency[] }) {
  const [open, setOpen] = useState(false);
  const urgent = pendencies.filter((p) => p.severity === 'urgente').length;
  const extra = pendencies.length - PREVIEW;

  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="text-base font-semibold text-gray-900">O que precisa de atenção</h2>
        {pendencies.length > 0 && (
          <p className="text-sm text-gray-500">
            {pendencies.length} {pendencies.length === 1 ? 'aviso' : 'avisos'}
            {urgent > 0 && <span className="font-medium text-status-danger">, {urgent} {urgent === 1 ? 'urgente' : 'urgentes'}</span>}
          </p>
        )}
      </div>

      <PendencyList pendencies={pendencies.slice(0, PREVIEW)} showProjectCode dismissible />

      {extra > 0 && (
        <button type="button" onClick={() => setOpen(true)} className="mt-3 text-sm font-medium text-brand hover:text-brand-dark">
          Ver todos os {pendencies.length} avisos
        </button>
      )}

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Todos os avisos"
          onClick={() => setOpen(false)}
        >
          <div
            className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 sm:rounded-2xl"
            style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom))' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-gray-900">Todos os avisos</h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Fechar" className="text-gray-400 hover:text-gray-700">
                <X size={20} />
              </button>
            </div>
            <PendencyList pendencies={pendencies} showProjectCode dismissible />
          </div>
        </div>
      )}
    </section>
  );
}
