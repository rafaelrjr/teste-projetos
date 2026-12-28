import Link from 'next/link';
import { getProjects, getLookups } from '@/lib/actions/projetos';
import { getVocabulary } from '@/lib/actions/vocabulario';
import { vocabOptions } from '@/lib/vocabulary';
import { ProjectSearchTable } from '@/components/projetos/project-search-table';
import { createClient } from '@/lib/supabase/server';
import { NewProjectLauncher } from '@/components/projetos/project-wizard';

export default async function ProjetosPage({ searchParams }: { searchParams: Promise<{ novo?: string }> }) {
  const [projects, { fundingSources, statuses }, vocab, params] = await Promise.all([
    getProjects(),
    getLookups(),
    getVocabulary(),
    searchParams,
  ]);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: profile } = user
    ? await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
    : { data: null };
  // Só administrador e gestor cadastram projetos (regra do banco).
  const canCreate = profile?.role === 'admin' || profile?.role === 'gestor';

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900">Projetos</h1>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {canCreate ? (
          <>
          <Link href="/projetos/importar" className="flex min-h-[40px] items-center rounded-md border border-gray-300 px-3 text-sm font-medium text-gray-700 hover:bg-gray-50">
            Importar planilha
          </Link>
          <NewProjectLauncher
            fundingSources={fundingSources.filter((f) => f.active !== false)}
            statuses={statuses.filter((s) => s.active !== false)}
            termTypeOptions={vocabOptions(vocab, 'term_type')}
            autoOpen={params.novo === '1'}
          />
          </>
          ) : (
            <p className="max-w-xs text-right text-xs text-gray-500">
              Seu perfil é de colaborador: você consulta os projetos, mas quem cadastra é o administrador ou o gestor.
            </p>
          )}
        </div>
      </div>

      <ProjectSearchTable projects={projects ?? []} />
    </div>
  );
}
