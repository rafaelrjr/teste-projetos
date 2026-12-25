'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { StatusBadge } from '@/components/projetos/status-badge';

type ProjectRow = {
  id: string;
  code: string;
  title: string;
  approved_value: number;
  funding_sources: { name: string } | null;
  project_statuses: { name: string } | null;
};

function formatCurrency(value: number) {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function ProjectSearchTable({ projects }: { projects: ProjectRow[] }) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter((p) => {
      const haystack = [
        p.code,
        p.title,
        p.funding_sources?.name ?? '',
        p.project_statuses?.name ?? '',
        String(p.approved_value),
        formatCurrency(p.approved_value),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [projects, query]);

  return (
    <div>
      <div className="mb-4 relative">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar por código, título, valor, status, fonte..."
          className="min-h-[48px] w-full rounded-xl border border-gray-300 bg-white py-2 pl-9 pr-3 text-base focus:border-brand focus:outline-none md:min-h-0 md:rounded-md md:text-sm"
        />
      </div>

      {/* Celular: cartões (a tabela fica só no computador) */}
      <ul className="space-y-3 md:hidden">
        {filtered.map((p) => (
          <li key={p.id}>
            <Link href={`/projetos/${p.id}`} className="block rounded-2xl bg-white p-4 active:bg-gray-50">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[17px] font-bold leading-snug text-gray-900">{p.title}</p>
                  <p className="mt-0.5 text-[13px] text-gray-600">
                    {p.code}
                    {p.funding_sources?.name ? ` · ${p.funding_sources.name}` : ''}
                  </p>
                </div>
                <StatusBadge status={p.project_statuses?.name ?? null} />
              </div>
              <p className="mt-3 text-[13px] text-gray-600">
                Valor aprovado <b className="text-gray-900">{formatCurrency(p.approved_value)}</b>
              </p>
            </Link>
          </li>
        ))}
        {filtered.length === 0 && (
          <li className="rounded-2xl bg-white p-6 text-center text-sm text-gray-500">
            {projects.length === 0 ? 'Nenhum projeto cadastrado ainda.' : 'Nenhum projeto encontrado para essa busca.'}
          </li>
        )}
      </ul>

      <div className="hidden overflow-x-auto rounded-2xl border border-gray-200 bg-white md:block">
        <table className="w-full text-sm">
          <thead className="border-b border-gray-200 bg-gray-50 text-left text-xs uppercase text-gray-500">
            <tr>
              <th className="px-4 py-3">Código</th>
              <th className="px-4 py-3">Título</th>
              <th className="px-4 py-3">Fonte</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Valor aprovado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {filtered.map((p) => (
              <tr key={p.id} className="hover:bg-gray-50">
                <td className="px-4 py-3">
                  <Link href={`/projetos/${p.id}`} className="font-medium text-brand hover:underline">
                    {p.code}
                  </Link>
                </td>
                <td className="px-4 py-3 text-gray-700">{p.title}</td>
                <td className="px-4 py-3 text-gray-500">{p.funding_sources?.name ?? '—'}</td>
                <td className="px-4 py-3">
                  <StatusBadge status={p.project_statuses?.name ?? null} />
                </td>
                <td className="px-4 py-3 text-right text-gray-700">{formatCurrency(p.approved_value)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {filtered.length === 0 && (
          <p className="p-6 text-center text-sm text-gray-400">
            {projects.length === 0 ? 'Nenhum projeto cadastrado ainda.' : 'Nenhum projeto encontrado para essa busca.'}
          </p>
        )}
      </div>
    </div>
  );
}
