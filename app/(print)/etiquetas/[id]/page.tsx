import { getProjectById } from '@/lib/actions/projetos';
import { notFound } from 'next/navigation';
import { LabelGenerator } from '@/components/projetos/label-generator';
import type { BudgetItem } from '@/lib/types/projeto';
import { getVocabulary } from '@/lib/actions/vocabulario';
import { vocabLabels } from '@/lib/vocabulary';
import { getOrganizationSettings } from '@/lib/actions/configuracoes';
import { getEntitlements } from '@/lib/billing/entitlements';
import { hasFeature } from '@/lib/billing/features';
import { UpgradeNotice } from '@/components/billing/upgrade-notice';

export default async function EtiquetasPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!hasFeature(await getEntitlements(), 'labels')) return <UpgradeNotice feature="Etiquetas de patrimônio" backHref={`/projetos/${id}`} />;
  const project = await getProjectById(id).catch((err) => { console.error('Erro ao buscar projeto:', err); return null; });
  if (!project) notFound();

  const budgetItems = (project.budget_items ?? []) as BudgetItem[];
  const org = await getOrganizationSettings().catch(() => null);
  const termTypeLabels = vocabLabels(await getVocabulary(), 'term_type');

  return (
    <LabelGenerator
      companyName={org?.company_name ?? ''}
      publicPageEnabled={Boolean(project.public_verification_enabled)}
      projectId={project.id}
      projectCode={project.code}
      projectTitle={project.title}
      trNumber={project.tr_number}
      termNumber={project.term_number}
      termType={project.term_type}
      termTypeLabels={termTypeLabels}
      amendmentNumber={project.parliamentary_amendment_number}
      grantingPartner={project.granting_partner}
      initialPatrimonyNumber={project.next_patrimony_number}
      budgetItems={budgetItems}
    />
  );
}
