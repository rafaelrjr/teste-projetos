import { getLookups } from '@/lib/actions/projetos';
import { ProjectForm } from '@/components/projetos/project-form';
import { getEntitlements } from '@/lib/billing/entitlements';
import { hasFeature } from '@/lib/billing/features';
import { getVocabulary } from '@/lib/actions/vocabulario';
import { vocabOptions, customFieldOptions } from '@/lib/vocabulary';

export default async function NovoProjetoPage() {
  const [{ fundingSources, statuses }, vocab] = await Promise.all([getLookups(), getVocabulary()]);

  return (
    <div>
      <h1 className="mb-6 text-xl font-semibold text-gray-900">Novo projeto</h1>
      <ProjectForm
        fundingSources={fundingSources.filter((f) => f.active !== false)}
        statuses={statuses.filter((s) => s.active !== false)}
        termTypeOptions={vocabOptions(vocab, 'term_type')}
        customFields={hasFeature(await getEntitlements(), 'custom_fields') ? customFieldOptions(vocab) : []}
      />
    </div>
  );
}
