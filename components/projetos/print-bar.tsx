'use client';

import { Printer } from 'lucide-react';

export function PrintBar({ backHref, hint }: { backHref: string; hint: string }) {
  return (
    <div className="sticky top-0 z-10 border-b border-gray-200 bg-white print:hidden">
      <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-8">
        <div className="min-w-0">
          <a href={backHref} className="text-sm text-gray-600 hover:text-gray-900">Voltar ao projeto</a>
          <p className="text-xs text-gray-500">{hint}</p>
        </div>
        <button type="button" onClick={() => window.print()} className="flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-dark">
          <Printer size={15} /> Imprimir / Salvar PDF
        </button>
      </div>
    </div>
  );
}
