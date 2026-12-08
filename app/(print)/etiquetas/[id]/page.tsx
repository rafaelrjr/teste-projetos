import { getProjectById } from '@/lib/actions/projetos';
import { notFound } from 'next/navigation';
import { LabelGenerator } from '@/components/projetos/label-generator';
import type { BudgetItem } from '@/lib/types/projeto';
import { getVocabulary } from '@/lib/actions/vocabulario';
import { vocabLabels } from '@/lib/vocabulary';

export default async function EtiquetasPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const project = await getProjectById(id).catch((err) => { console.error('Erro ao buscar projeto:', err); return null; });
  if (!project) notFound();

  const budgetItems = (project.budget_items ?? []) as BudgetItem[];
  const termTypeLabels = vocabLabels(await getVocabulary(), 'term_type');

  return (
    <LabelGenerator
      projectId={project.id}
      projectCode={project.code}
      projectTitle={project.title}
      trNumber={project.tr_number}
      termNumber={project.term_number}
      termType={project.term_type}
      termTypeLabels={termTypeLabels}
      amendmentNumber={project.parliamentary_amendment_number}
      initialPatrimonyNumber={project.next_patrimony_number}
      budgetItems={budgetItems}
    />
  );
}
