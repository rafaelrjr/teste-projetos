import { getProjectById, getLookups } from '@/lib/actions/projetos';
import { ProjectForm } from '@/components/projetos/project-form';
import { notFound } from 'next/navigation';
import { getEntitlements } from '@/lib/billing/entitlements';
import { hasFeature } from '@/lib/billing/features';
import { getVocabulary } from '@/lib/actions/vocabulario';
import { vocabOptions, customFieldOptions } from '@/lib/vocabulary';
import type { Project } from '@/lib/types/projeto';

export default async function EditarProjetoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [project, { fundingSources, statuses }, vocab] = await Promise.all([
    getProjectById(id).catch((err) => { console.error('Erro ao buscar projeto:', err); return null; }),
    getLookups(),
    getVocabulary(),
  ]);

  if (!project) notFound();

  return (
    <div>
      <h1 className="mb-6 text-xl font-semibold text-gray-900">Editar projeto</h1>
      <ProjectForm
        // Itens desativados saem da lista, exceto o que este projeto já usa.
        fundingSources={fundingSources.filter((f) => f.active !== false || f.id === project.funding_source_id)}
        statuses={statuses.filter((s) => s.active !== false || s.id === project.status_id)}
        termTypeOptions={vocabOptions(vocab, 'term_type', project.term_type)}
        customFields={hasFeature(await getEntitlements(), 'custom_fields') ? customFieldOptions(vocab, (project as unknown as Project).custom_values) : []}
        initialData={project as unknown as Project}
      />
    </div>
  );
}
