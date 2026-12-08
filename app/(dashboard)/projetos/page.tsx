import Link from 'next/link';
import { Plus, Sparkles } from 'lucide-react';
import { getProjects } from '@/lib/actions/projetos';
import { ProjectSearchTable } from '@/components/projetos/project-search-table';

export default async function ProjetosPage() {
  const projects = await getProjects();

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900">Projetos</h1>
        <div className="flex gap-2">
          <Link
            href="/projetos/gerar"
            className="flex items-center gap-1.5 rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            <Sparkles size={16} />
            Gerar com IA
          </Link>
          <Link
            href="/projetos/novo"
            className="flex items-center gap-1.5 rounded-md bg-brand px-3 py-2 text-sm font-medium text-white hover:bg-brand-dark"
          >
            <Plus size={16} />
            Novo projeto
          </Link>
        </div>
      </div>

      <ProjectSearchTable projects={projects ?? []} />
    </div>
  );
}
