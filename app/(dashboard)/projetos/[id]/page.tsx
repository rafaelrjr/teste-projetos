import { getProjectById } from '@/lib/actions/projetos';
import { resolvePhotoUrls } from '@/lib/actions/fotos';
import { getProjectChecklist, listDismissedPendencies } from '@/lib/actions/pendencias';
import { getProjectTimeline } from '@/lib/actions/timeline';
import { getVocabulary } from '@/lib/actions/vocabulario';
import { vocabLabels, vocabOptions } from '@/lib/vocabulary';
import { StatusBadge } from '@/components/projetos/status-badge';
import { DocumentUploadForm } from '@/components/projetos/document-upload-form';
import { DocumentList } from '@/components/projetos/document-list';
import { SupplierDocumentUploadForm } from '@/components/projetos/supplier-document-upload-form';
import { SupplierDocumentList } from '@/components/projetos/supplier-document-list';
import { BudgetItemForm } from '@/components/projetos/budget-item-form';
import { BudgetItemList } from '@/components/projetos/budget-item-list';
import { InvoiceForm } from '@/components/projetos/invoice-form';
import { InvoiceList } from '@/components/projetos/invoice-list';
import { ReceiptDeclarationForm } from '@/components/projetos/receipt-declaration-form';
import { PhotoUploadForm } from '@/components/projetos/photo-upload-form';
import { PhotoGallery } from '@/components/projetos/photo-gallery';
import { BankStatementsSection } from '@/components/projetos/bank-statements-section';
import { PendencyList } from '@/components/projetos/pendency-list';
import { DismissedPendencies } from '@/components/projetos/dismissed-pendencies';
import { ProjectTimeline } from '@/components/projetos/project-timeline';
import { AIAnalysisPanel } from '@/components/projetos/ai-analysis-panel';
import { RequirementForm } from '@/components/projetos/requirement-form';
import { DeleteProjectButton } from '@/components/projetos/delete-project-button';
import { RequirementList } from '@/components/projetos/requirement-list';
import Link from 'next/link';
import { FileText, Tag, Pencil } from 'lucide-react';
import { notFound } from 'next/navigation';
import type {
  BudgetItem,
  ProjectDocument,
  ProjectRequirement,
  Invoice,
  ProjectPhoto,
  BankStatement,
  SupplierDocument,
} from '@/lib/types/projeto';

function formatCurrency(value: number) {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export default async function ProjetoDetalhePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const project = await getProjectById(id).catch((err) => {
    // Loga o erro de verdade nos Runtime Logs da Vercel — sem isso, qualquer
    // erro de banco (ex: coluna renomeada numa migration ainda não
    // sincronizada com o código publicado) virava um 404 genérico e
    // enganoso, sem pista nenhuma de causa.
    console.error('Erro ao buscar projeto:', err);
    return null;
  });

  if (!project) notFound();

  const budgetItems = (project.budget_items ?? []) as BudgetItem[];
  const documents = (project.project_documents ?? []) as ProjectDocument[];
  const requirements = (project.project_requirements ?? []) as ProjectRequirement[];
  const invoices = (project.invoices ?? []) as (Invoice & { invoice_items?: import('@/lib/types/projeto').InvoiceItem[] })[];
  const photos = await resolvePhotoUrls((project.project_photos ?? []) as ProjectPhoto[]);
  const bankStatements = (project.bank_statements ?? []) as BankStatement[];
  const supplierDocuments = (project.supplier_documents ?? []) as SupplierDocument[];
  const checklist = await getProjectChecklist(project.id);
  const dismissedPendencies = await listDismissedPendencies(project.id).catch(() => []);
  const timeline = await getProjectTimeline(project.id);
  const vocab = await getVocabulary();

  const totalPlanned = budgetItems.reduce(
    (sum, item) => sum + item.quantity_planned * item.unit_value_planned,
    0
  );
  const totalExecuted = budgetItems.reduce((sum, item) => sum + item.total_value_executed, 0);

  return (
    <div className="max-w-4xl space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="mb-1 flex items-center gap-3">
            <h1 className="text-xl font-semibold text-gray-900">
              {project.code} — {project.title}
            </h1>
            <StatusBadge status={(project.project_statuses as { name: string } | null)?.name ?? null} />
          </div>
          <p className="text-sm text-gray-500">
            {(project.funding_sources as { name: string } | null)?.name ?? 'Sem fonte de recurso'}
            {project.granting_partner ? ` · ${project.granting_partner}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/projetos/${project.id}/editar`}
            className="flex items-center gap-1.5 rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
          >
            <Pencil size={14} />
            Editar
          </Link>
          <Link
            href={`/etiquetas/${project.id}`}
            className="flex items-center gap-1.5 rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
          >
            <Tag size={14} />
            Etiquetas
          </Link>
          <Link
            href={`/relatorio/${project.id}?modo=resumido`}
            className="flex items-center gap-1.5 rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
            title="PDFs e documentos aparecem apenas listados — abre rápido"
          >
            <FileText size={14} />
            Relatório resumido
          </Link>
          <Link
            href={`/relatorio/${project.id}?modo=completo`}
            className="flex items-center gap-1.5 rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
            title="Inclui as imagens e as páginas dos PDFs — demora mais para abrir"
          >
            <FileText size={14} />
            Relatório completo
          </Link>
          <DeleteProjectButton projectId={project.id} projectCode={project.code} />
        </div>
      </div>

      {/* Rascunho gerado por IA (se o projeto nasceu do gerador) */}
      {project.ai_draft && (
        <section>
          <details className="rounded-2xl border border-brand/20 bg-brand-50 p-4">
            <summary className="cursor-pointer text-sm font-semibold text-gray-900">
              📝 Rascunho gerado por IA — clique para revisar
            </summary>
            <div className="mt-3 whitespace-pre-line rounded-lg bg-white p-4 text-sm text-gray-700">
              {project.ai_draft}
            </div>
            {Array.isArray(project.ai_draft_warnings) && project.ai_draft_warnings.length > 0 && (
              <div className="mt-3 rounded-lg bg-status-warn/10 p-3 text-sm text-gray-700">
                <p className="mb-1 font-medium text-status-warn">Inconsistências apontadas na geração:</p>
                {(project.ai_draft_warnings as string[]).map((w, i) => (
                  <p key={i}>• {w}</p>
                ))}
              </div>
            )}
          </details>
        </section>
      )}

      {/* Checklist automático de pendências */}
      <section>
        <h2 className="mb-3 text-sm font-semibold text-gray-900">O que falta neste projeto</h2>
        <PendencyList pendencies={checklist} dismissible />
        <DismissedPendencies dismissed={dismissedPendencies} budgetItems={budgetItems} projectId={project.id} />
      </section>

      {/* Resumo financeiro */}
      <section className="grid grid-cols-4 gap-4">
        <div className="rounded-2xl border border-gray-200 bg-white p-4">
          <p className="text-xs uppercase text-gray-500">Aprovado</p>
          <p className="mt-1 text-lg font-semibold">{formatCurrency(project.approved_value)}</p>
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-4">
          <p className="text-xs uppercase text-gray-500">Orçado (itens)</p>
          <p className="mt-1 text-lg font-semibold">{formatCurrency(totalPlanned)}</p>
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-4">
          <p className="text-xs uppercase text-gray-500">Executado</p>
          <p className="mt-1 text-lg font-semibold">{formatCurrency(totalExecuted)}</p>
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-4">
          <p className="text-xs uppercase text-gray-500">Saldo</p>
          <p className="mt-1 text-lg font-semibold">
            {formatCurrency(project.approved_value - totalExecuted)}
          </p>
        </div>
      </section>

      {/* Itens de orçamento */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-gray-900">
            Itens do orçamento — previsto x executado
          </h2>
          <BudgetItemForm projectId={project.id} categoryOptions={vocabOptions(vocab, 'budget_category')} />
        </div>
        <BudgetItemList
          items={budgetItems}
          projectId={project.id}
          categoryLabels={vocabLabels(vocab, 'budget_category')}
          categoryOptions={vocabOptions(vocab, 'budget_category')}
        />
      </section>

      {/* Notas fiscais e pagamentos */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-gray-900">Notas fiscais e pagamentos</h2>
          <InvoiceForm projectId={project.id} budgetItems={budgetItems} />
        </div>
        <InvoiceList invoices={invoices} budgetItems={budgetItems} projectId={project.id} />

        <div className="mt-3">
          <ReceiptDeclarationForm
            projectId={project.id}
            termNumber={project.term_number}
            invoices={invoices}
            budgetItems={budgetItems}
          />
        </div>
      </section>

      {/* Documentação de fornecedores: orçamentos, CNDs e outros */}
      <section>
        <h2 className="mb-3 text-sm font-semibold text-gray-900">
          Documentação de fornecedores — orçamentos, CNDs e regularidade
        </h2>
        <div className="mb-4">
          <SupplierDocumentUploadForm
            projectId={project.id}
            budgetItems={budgetItems}
            typeOptions={vocabOptions(vocab, 'supplier_document_type')}
          />
        </div>
        <SupplierDocumentList
          documents={supplierDocuments}
          budgetItems={budgetItems}
          projectId={project.id}
          typeLabels={vocabLabels(vocab, 'supplier_document_type')}
        />
      </section>

      {/* Fotos de comprovação */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-gray-900">Fotos de comprovação</h2>
          <PhotoUploadForm projectId={project.id} budgetItems={budgetItems} />
        </div>
        <PhotoGallery photos={photos} budgetItems={budgetItems} projectId={project.id} projectCode={project.code} />
      </section>

      {/* Extratos bancários */}
      <section>
        <h2 className="mb-3 text-sm font-semibold text-gray-900">Extratos bancários</h2>
        <BankStatementsSection statements={bankStatements} projectId={project.id} />
      </section>

      {/* Requisitos / conformidade */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-gray-900">Regras e requisitos do projeto</h2>
          <RequirementForm projectId={project.id} />
        </div>
        <RequirementList requirements={requirements} projectId={project.id} />
      </section>

      {/* Análise por IA */}
      <section>
        <h2 className="mb-3 text-sm font-semibold text-gray-900">Análise por IA (Fase 4)</h2>
        <AIAnalysisPanel projectId={project.id} documents={documents} />
      </section>

      {/* Documentos-base */}
      <section>
        <h2 className="mb-3 text-sm font-semibold text-gray-900">Documentos-base</h2>
        <div className="mb-4">
          <DocumentUploadForm projectId={project.id} typeOptions={vocabOptions(vocab, 'document_type')} />
        </div>
        <DocumentList documents={documents} projectId={project.id} typeLabels={vocabLabels(vocab, 'document_type')} />
      </section>

      {/* Timeline do projeto */}
      <section>
        <h2 className="mb-3 text-sm font-semibold text-gray-900">Linha do tempo</h2>
        <div className="rounded-2xl border border-gray-200 bg-white p-5">
          <ProjectTimeline events={timeline} />
        </div>
      </section>
    </div>
  );
}
