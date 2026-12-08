'use client';

import Link from 'next/link';
import { ArrowLeft, Printer } from 'lucide-react';

export function PrintActionBar({ projectId, title }: { projectId: string; title: string }) {
  return (
    <div className="sticky top-0 z-10 flex items-center justify-between border-b border-gray-200 bg-white px-6 py-3 print:hidden">
      <Link
        href={`/projetos/${projectId}`}
        className="flex items-center gap-1.5 text-sm text-gray-600 hover:text-gray-900"
      >
        <ArrowLeft size={16} />
        Voltar ao projeto
      </Link>
      <p className="text-sm font-medium text-gray-500">{title}</p>
      <button
        onClick={() => window.print()}
        className="flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark"
      >
        <Printer size={16} />
        Imprimir / Salvar PDF
      </button>
    </div>
  );
}
