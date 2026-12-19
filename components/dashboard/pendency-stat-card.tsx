'use client';

import { useState } from 'react';
import { useEscape } from '@/lib/hooks/use-escape';
import { Bell, X } from 'lucide-react';
import { PendencyList } from '@/components/projetos/pendency-list';
import type { Pendency } from '@/lib/actions/pendencias';

export function PendencyStatCard({ pendencies }: { pendencies: Pendency[] }) {
  const [open, setOpen] = useState(false);
  useEscape(open, () => setOpen(false));
  const urgentCount = pendencies.filter((p) => p.severity === 'urgente').length;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="relative overflow-hidden rounded-2xl bg-gradient-amber p-5 text-left text-white transition-transform hover:scale-[1.02]"
      >
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-medium opacity-90">Pendências</p>
            <p className="mt-1 text-3xl font-bold">{pendencies.length}</p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20">
            <Bell size={18} />
          </div>
        </div>
        <p className="mt-3 text-xs opacity-80">
          {urgentCount > 0 ? `${urgentCount} urgente(s) — toque para ver` : 'Toque para ver detalhes'}
        </p>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setOpen(false)}
        >
          <div
            className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 sm:rounded-2xl"
            style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom))' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-gray-900">Todas as pendências</h2>
              <button onClick={() => setOpen(false)} className="text-gray-400 hover:text-gray-700">
                <X size={20} />
              </button>
            </div>
            <PendencyList pendencies={pendencies} showProjectCode dismissible />
          </div>
        </div>
      )}
    </>
  );
}
