'use client';

import { useState } from 'react';
import { History, X } from 'lucide-react';
import { useEscape } from '@/lib/hooks/use-escape';

// O histórico do projeto não aparece sozinho: fica atrás deste botão.
export function ProjectHistoryButton({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  useEscape(open, () => setOpen(false));

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-1.5 rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
      >
        <History size={14} />
        Histórico
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Histórico do projeto"
          onClick={() => setOpen(false)}
        >
          <div
            className="flex max-h-[85vh] w-full max-w-md flex-col rounded-t-2xl bg-white shadow-xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
              <h2 className="text-base font-semibold text-gray-900">Histórico do projeto</h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Fechar" className="text-gray-400 hover:text-gray-700">
                <X size={18} />
              </button>
            </div>
            <div className="overflow-y-auto px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">{children}</div>
          </div>
        </div>
      )}
    </>
  );
}
