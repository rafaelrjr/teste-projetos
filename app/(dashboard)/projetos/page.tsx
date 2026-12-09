import { getProjects, getLookups } from '@/lib/actions/projetos';
import { getVocabulary } from '@/lib/actions/vocabulario';
import { vocabOptions } from '@/lib/vocabulary';
import { ProjectSearchTable } from '@/components/projetos/project-search-table';
import { NewProjectLauncher } from '@/components/projetos/project-wizard';

export default async function ProjetosPage({ searchParams }: { searchParams: Promise<{ novo?: string }> }) {
  const [projects, { fundingSources, statuses }, vocab, params] = await Promise.all([
    getProjects(),
    getLookups(),
    getVocabulary(),
    searchParams,
  ]);

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900">Projetos</h1>
        <div className="flex gap-2">
          <NewProjectLauncher
            fundingSources={fundingSources.filter((f) => f.active !== false)}
            statuses={statuses.filter((s) => s.active !== false)}
            termTypeOptions={vocabOptions(vocab, 'term_type')}
            autoOpen={params.novo === '1'}
          />
        </div>
      </div>

      <ProjectSearchTable projects={projects ?? []} />
    </div>
  );
}
