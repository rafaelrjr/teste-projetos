import { ProjectGeneratorForm } from '@/components/projetos/project-generator-form';
import { getVocabulary } from '@/lib/actions/vocabulario';
import { vocabLabels } from '@/lib/vocabulary';

export default async function GerarProjetoPage() {
  const vocab = await getVocabulary();

  return (
    <div className="max-w-3xl">
      <h1 className="mb-1 text-xl font-semibold text-gray-900">Gerar projeto com IA</h1>
      <p className="mb-6 text-sm text-gray-500">
        Anexe o edital (ou termo de referência/lei) em PDF e informe as diretrizes — a IA escreve um
        rascunho, que você revisa antes de criar o projeto.
      </p>
      <ProjectGeneratorForm categoryLabels={vocabLabels(vocab, 'budget_category')} />
    </div>
  );
}
