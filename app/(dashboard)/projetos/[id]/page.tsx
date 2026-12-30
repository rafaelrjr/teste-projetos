import { getProjectById } from '@/lib/actions/projetos';
import { resolvePhotoUrls } from '@/lib/actions/fotos';
import { getProjectChecklist, listDismissedPendencies } from '@/lib/actions/pendencias';
import { getProjectTimeline } from '@/lib/actions/timeline';
import { getVocabulary } from '@/lib/actions/vocabulario';
import { vocabLabels, vocabOptions, customFieldRows } from '@/lib/vocabulary';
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
import { YieldsSection } from '@/components/projetos/yields-section';
import { getProjectYields } from '@/lib/data/yields';
import { PendencyList } from '@/components/projetos/pendency-list';
import { DismissedPendencies } from '@/components/projetos/dismissed-pendencies';
import { ProjectTimeline } from '@/components/projetos/project-timeline';
import { ProjectTabs, type ProjectTab } from '@/components/projetos/project-tabs';
import { ProjectHistoryButton } from '@/components/projetos/project-history-button';
import { Section } from '@/components/projetos/section';
import { AIAnalysisPanel } from '@/components/projetos/ai-analysis-panel';
import { RequirementForm } from '@/components/projetos/requirement-form';
import { DeleteProjectButton } from '@/components/projetos/delete-project-button';
import { RequirementList } from '@/components/projetos/requirement-list';
import { CoverPicker } from '@/components/projetos/cover-picker';
import { resolveCover } from '@/lib/utils/capa';
import { PlanForm } from '@/components/projetos/plan-form';
import { GoalsSection } from '@/components/projetos/goals-section';
import { DisbursementSection } from '@/components/projetos/disbursement-section';
import { SigefExtrasForm } from '@/components/projetos/sigef-extras';
import { getSigefExtras } from '@/lib/data/sigef-campos';
import { PortalGuide, type PortalGuideData } from '@/components/projetos/portal-guide';
import { PORTALS, portalSections, portalFieldStatus, type PortalKey, type PortalCtx } from '@/lib/utils/portais';
import { goalPercent } from '@/lib/utils/metas';
import { summarizeFinance, percentOf } from '@/lib/utils/financeiro';
import { visibleSections } from '@/lib/public-page/sections';
import { PublicVerificationCard } from '@/components/projetos/public-verification-card';
import { currentUserIsStaff } from '@/lib/auth/is-staff';
import Link from 'next/link';
import { getEntitlements } from '@/lib/billing/entitlements';
import { hasFeature } from '@/lib/billing/features';
import { FileText, Tag, Pencil, Printer } from 'lucide-react';
import { notFound } from 'next/navigation';
import type {
  BudgetItem,
  ProjectDocument,
  ProjectRequirement,
  Invoice,
  ProjectPhoto,
  BankStatement,
  SupplierDocument,
  Project,
  ProjectGoal,
  ProjectDisbursement,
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

  const canEdit = await currentUserIsStaff();
  const entitlements = await getEntitlements();
  const canPortalGuide = hasFeature(entitlements, 'portal_guide');
  const canPrintProject = hasFeature(entitlements, 'print_project');

  const budgetItems = (project.budget_items ?? []) as BudgetItem[];
  const documents = (project.project_documents ?? []) as ProjectDocument[];
  const requirements = (project.project_requirements ?? []) as ProjectRequirement[];
  const invoices = (project.invoices ?? []) as (Invoice & { invoice_items?: import('@/lib/types/projeto').InvoiceItem[] })[];
  const photos = await resolvePhotoUrls((project.project_photos ?? []) as ProjectPhoto[]);
  const bankStatements = (project.bank_statements ?? []) as BankStatement[];
  const yields = await getProjectYields(project.id);
  const supplierDocuments = (project.supplier_documents ?? []) as SupplierDocument[];
  const goals = ((project.project_goals ?? []) as ProjectGoal[]).slice().sort((a, b) => a.number - b.number);
  const disbursements = (project.project_disbursements ?? []) as ProjectDisbursement[];
  const checklist = await getProjectChecklist(project.id);
  const dismissedPendencies = await listDismissedPendencies(project.id).catch(() => []);
  const timeline = await getProjectTimeline(project.id);
  const vocab = await getVocabulary();
  const sigefExtras = canPortalGuide ? await getSigefExtras(project.id) : null;

  const totalPlanned = budgetItems.reduce(
    (sum, item) => sum + item.quantity_planned * item.unit_value_planned,
    0
  );
  const totalExecuted = budgetItems.reduce((sum, item) => sum + item.total_value_executed, 0);

  const fin = summarizeFinance(budgetItems, invoices);
  const executedPctRaw = percentOf(totalExecuted, project.approved_value);
  const executedPct = Math.min(100, executedPctRaw);
  const customRows = customFieldRows(vocab, (project as { custom_values?: Record<string, string> | null }).custom_values);
  const checklistOf = (prefix: string) => checklist.filter((c) => c.id.startsWith(prefix)).length;

  const portalCtx: PortalCtx = {
    project: project as unknown as Project,
    goals,
    disbursements,
    extras: sigefExtras,
    budgetItems,
    categoryLabels: vocabLabels(vocab, 'budget_category'),
  };
  const portalGuides: PortalGuideData[] = (Object.keys(PORTALS) as PortalKey[]).map((k) => ({
    key: k,
    label: PORTALS[k].label,
    description: PORTALS[k].description,
    missing: portalFieldStatus(k, portalCtx).missing,
    sections: portalSections(k, portalCtx).map((sec) => ({
      section: sec.section,
      fields: sec.fields.map((f) => ({ label: f.label, hint: f.hint, required: f.required, manual: f.manual, text: f.value(portalCtx) })),
    })),
  }));
  const goalsDone = goals.filter((g) => g.status === 'cumprida' || g.status === 'superada').length;

  const tabs: ProjectTab[] = [
    {
      id: 'resumo',
      label: 'Resumo',
      alert: checklist.length,
      content: (
        <>
          <section className="overflow-hidden rounded-lg border border-gray-200 bg-white"><div className="-ml-px -mt-px grid grid-cols-2 md:grid-cols-3">
            {[
              ['Aprovado', formatCurrency(project.approved_value)],
              ['Orçado nos itens', formatCurrency(totalPlanned)],
              ['Executado (lançado nas notas)', formatCurrency(totalExecuted)],
              ['Pago', formatCurrency(fin.paid)],
              ['A pagar', formatCurrency(fin.pending)],
              ['Saldo (aprovado − executado)', formatCurrency(project.approved_value - totalExecuted)],
            ].map(([label, value], i) => (
              <div key={label} className="border-l border-t border-gray-200 p-4">
                <p className="text-xs text-gray-500">{label}</p>
                <p className="mt-1 text-lg font-semibold tabular-nums text-gray-900">{value}</p>
              </div>
            ))}
            </div>
            <div className="border-t border-gray-200 px-4 py-3">
              <div className="flex items-center justify-between text-xs text-gray-500">
                <span>Executado em relação ao aprovado</span>
                <span className="tabular-nums">{executedPctRaw}%</span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-gray-100">
                <div className="h-full rounded-full bg-brand" style={{ width: `${executedPct}%` }} />
              </div>
            </div>
          </section>

          {customRows.length > 0 && (
            <section className="rounded-lg border border-gray-200 bg-white p-4">
              <dl className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
                {customRows.map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-xs text-gray-500">{k}</dt>
                    <dd className="text-sm text-gray-900">{v}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {(fin.overItems.length > 0 || fin.unlinkedCount > 0 || executedPctRaw > 100) && (
            <div className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              {executedPctRaw > 100 && <p>O executado passou do valor aprovado do projeto.</p>}
              {fin.overItems.length > 0 && (
                <p>
                  {fin.overItems.length === 1 ? '1 item passou' : `${fin.overItems.length} itens passaram`} da quantidade ou do valor previsto:{' '}
                  {fin.overItems.slice(0, 3).map((i) => i.item_name).join(', ')}
                  {fin.overItems.length > 3 ? '…' : ''}. Confira na aba Orçamento.
                </p>
              )}
              {fin.unlinkedCount > 0 && (
                <p>
                  {fin.unlinkedCount === 1 ? '1 nota fiscal está' : `${fin.unlinkedCount} notas fiscais estão`} sem item vinculado e por isso não entra no "Executado". Vincule em Notas e fornecedores.
                </p>
              )}
            </div>
          )}

          <PublicVerificationCard
            projectId={project.id}
            enabled={Boolean(project.public_verification_enabled)}
            withFiles={Boolean(project.public_verification_files)}
            readOnly={!canEdit}
            sections={visibleSections(project.public_sections)}
            message={project.public_message ?? ''}
          />

          <Section title="O que falta neste projeto" description="Os avisos somem sozinhos quando a ação é feita.">
            <PendencyList pendencies={checklist} dismissible={canEdit} readOnly={!canEdit} />
            <DismissedPendencies dismissed={dismissedPendencies} budgetItems={budgetItems} projectId={project.id} readOnly={!canEdit} />
          </Section>

          {project.ai_draft && (
            <section>
              <details className="rounded-lg border border-gray-200 bg-white p-4">
                <summary className="cursor-pointer text-sm font-semibold text-gray-900">Rascunho gerado pela IA (abrir para revisar)</summary>
                <div className="mt-3 whitespace-pre-line rounded-md bg-gray-50 p-4 text-sm text-gray-700">{project.ai_draft}</div>
                {Array.isArray(project.ai_draft_warnings) && project.ai_draft_warnings.length > 0 && (
                  <div className="mt-3 rounded-md bg-status-warn-50 p-3 text-sm text-gray-700">
                    <p className="mb-1 font-medium text-gray-900">Inconsistências apontadas na geração:</p>
                    {(project.ai_draft_warnings as string[]).map((w, i) => (
                      <p key={i}>• {w}</p>
                    ))}
                  </div>
                )}
              </details>
            </section>
          )}
        </>
      ),
    },
    {
      id: 'orcamento',
      label: 'Orçamento',
      count: budgetItems.length,
      content: (
        <>
        <section className="overflow-hidden rounded-lg border border-gray-200 bg-white">
          <div className="-ml-px -mt-px grid grid-cols-2 md:grid-cols-4">
            {[
              ['Aprovado', formatCurrency(project.approved_value), false],
              ['Orçado nos itens', formatCurrency(totalPlanned), false],
              [totalPlanned > project.approved_value ? 'Passou do aprovado' : 'Falta orçar', formatCurrency(Math.abs(project.approved_value - totalPlanned)), totalPlanned > project.approved_value],
              ['Executado (lançado nas notas)', formatCurrency(totalExecuted), false],
            ].map(([label, value, warn]) => (
              <div key={String(label)} className="border-l border-t border-gray-200 p-4">
                <p className="text-xs text-gray-500">{label}</p>
                <p className={`mt-1 text-lg font-semibold tabular-nums ${warn ? 'text-amber-700' : 'text-gray-900'}`}>{value}</p>
              </div>
            ))}
          </div>
          <div className="border-t border-gray-200 px-4 py-3">
            <div className="flex items-center justify-between text-xs text-gray-500">
              <span>Orçado em relação ao aprovado</span>
              <span className="tabular-nums">{percentOf(totalPlanned, project.approved_value)}%</span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-gray-100">
              <div className="h-full rounded-full bg-brand" style={{ width: `${Math.min(100, percentOf(totalPlanned, project.approved_value))}%` }} />
            </div>
          </div>
        </section>
        <Section
          title="Itens do orçamento"
          description="O que estava previsto e quanto já foi executado. A execução vem das notas fiscais."
          action={canEdit ? <BudgetItemForm projectId={project.id} categoryOptions={vocabOptions(vocab, 'budget_category')} /> : undefined}
        >
          <BudgetItemList
            items={budgetItems}
            projectId={project.id}
            categoryLabels={vocabLabels(vocab, 'budget_category')}
            categoryOptions={vocabOptions(vocab, 'budget_category')}
            readOnly={!canEdit}
          />
        </Section>
        </>
      ),
    },
    {
      id: 'plano',
      label: 'Plano de trabalho',
      count: goals.length,
      content: (
        <>
          {canPrintProject ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-200 bg-white px-4 py-3">
            <p className="text-sm text-gray-600">Gere o projeto completo, com tudo o que está cadastrado aqui, para imprimir ou salvar em PDF e apresentar a financiadores.</p>
            <a href={`/proposta/${project.id}`} target="_blank" rel="noopener noreferrer" className="flex shrink-0 items-center gap-1.5 rounded-md bg-brand px-3 py-2 text-sm font-medium text-white hover:bg-brand-dark">
              <Printer size={15} /> Imprimir projeto
            </a>
          </div>
          ) : (
            <p className="rounded-lg border border-dashed border-gray-300 bg-white px-4 py-3 text-sm text-gray-600">A impressão do projeto completo faz parte do plano Profissional. <Link href="/configuracoes#plano" className="font-medium text-brand underline">Ver planos</Link></p>
          )}
          <Section title="Capa do projeto impresso" description="Marque o que deve aparecer na capa. A escolha vale só para este projeto.">
            <CoverPicker projectId={project.id} selected={resolveCover((project as unknown as { cover_fields?: unknown }).cover_fields)} readOnly={!canEdit} />
          </Section>
          <Section title="Metas e andamento" description="Cada meta tem indicador, quantidade e prazo. Atualize o andamento durante a execução: ele alimenta o relatório e a prestação de contas.">
            {goals.length > 0 && (
              <p className="mb-3 text-sm text-gray-600">
                {goalsDone} de {goals.length} {goals.length === 1 ? 'meta cumprida' : 'metas cumpridas'}
                {goals.length > 0 && ` · média de ${Math.round(goals.reduce((s, g) => s + Math.min(100, goalPercent(g)), 0) / goals.length)}% realizado`}
              </p>
            )}
            <GoalsSection projectId={project.id} goals={goals} readOnly={!canEdit} />
          </Section>

          <Section title="Cronograma de desembolso" description="Quando cada repasse está previsto e se já foi recebido.">
            <DisbursementSection projectId={project.id} items={disbursements} readOnly={!canEdit} />
          </Section>

          <Section title="Textos do plano" description="Objeto, justificativa, objetivos, público e resultados. São os mesmos campos pedidos pelo GovGestão, SIGEF/SC e Transferegov.">
            <PlanForm project={project as unknown as Project} readOnly={!canEdit} />
          </Section>

          {canPortalGuide ? (
            <Section title="Roteiro para os portais" description="Os campos de cada sistema, na ordem da tela, com o texto pronto para copiar e colar.">
              <PortalGuide
                portals={portalGuides}
                extras={sigefExtras ? {
                  sigef: (
                    <details className="rounded-lg border border-brand/30 bg-gray-50 p-3">
                      <summary className="cursor-pointer text-sm font-semibold text-gray-900">Campos do SIGEF: contrapartida, itens e etapas das metas</summary>
                      <div className="mt-3">
                        <SigefExtrasForm projectId={project.id} data={sigefExtras} canEdit={canEdit} />
                      </div>
                    </details>
                  ),
                } : undefined}
              />
            </Section>
          ) : (
            <p className="rounded-lg border border-dashed border-gray-300 bg-white px-4 py-3 text-sm text-gray-600">O roteiro para os portais (texto pronto para copiar e colar) faz parte do plano Profissional. <Link href="/configuracoes#plano" className="font-medium text-brand underline">Ver planos</Link></p>
          )}
        </>
      ),
    },
    {
      id: 'notas',
      label: 'Notas e fornecedores',
      count: invoices.length,
      alert: checklistOf('pag-'),
      content: (
        <>
          <Section
            title="Notas fiscais e pagamentos"
            description="Cadastre a nota, vincule os itens comprados e registre o pagamento."
            action={canEdit ? <InvoiceForm projectId={project.id} budgetItems={budgetItems} /> : undefined}
          >
            <InvoiceList invoices={invoices} budgetItems={budgetItems} projectId={project.id} readOnly={!canEdit} />
            {canEdit && (
            <div className="mt-3">
              <ReceiptDeclarationForm
                projectId={project.id}
                termNumber={project.term_number}
                invoices={invoices}
                budgetItems={budgetItems}
              />
            </div>
            )}
          </Section>

          <Section title="Documentos de fornecedores" description="Orçamentos, certidões (CNDs) e documentos de regularidade.">
            {canEdit && (
              <div className="mb-4">
                <SupplierDocumentUploadForm
                  projectId={project.id}
                  budgetItems={budgetItems}
                  typeOptions={vocabOptions(vocab, 'supplier_document_type')}
                />
              </div>
            )}
            <SupplierDocumentList
              documents={supplierDocuments}
              budgetItems={budgetItems}
              projectId={project.id}
              typeLabels={vocabLabels(vocab, 'supplier_document_type')}
              readOnly={!canEdit}
            />
          </Section>
        </>
      ),
    },
    {
      id: 'comprovacao',
      label: 'Fotos e extratos',
      count: photos.length + bankStatements.length,
      alert: checklistOf('foto-') + checklistOf('extrato') + checklistOf('rendimento'),
      content: (
        <>
          <Section
            title="Fotos de comprovação"
            description="Mostram que o item foi recebido e está em uso."
            action={canEdit ? <PhotoUploadForm projectId={project.id} budgetItems={budgetItems} /> : undefined}
          >
            <PhotoGallery photos={photos} budgetItems={budgetItems} projectId={project.id} projectCode={project.code} readOnly={!canEdit} />
          </Section>

          <Section title="Extratos bancários" description="Contas do projeto e o extrato de cada período.">
            <BankStatementsSection statements={bankStatements} projectId={project.id} readOnly={!canEdit} />
          </Section>

          <Section title="Rendimentos e devoluções" description="O que a conta de aplicação rendeu e o que foi devolvido ao financiador, com o comprovante. Não é nota fiscal.">
            <YieldsSection entries={yields} projectId={project.id} readOnly={!canEdit} />
          </Section>
        </>
      ),
    },
    {
      id: 'documentos',
      label: 'Documentos e regras',
      count: documents.length + requirements.length,
      alert: checklistOf('req-'),
      content: (
        <>
          <Section title="Documentos do projeto" description="Edital, termo, plano de trabalho e outros documentos que dão base ao projeto.">
            {canEdit && (
              <div className="mb-4">
                <DocumentUploadForm projectId={project.id} typeOptions={vocabOptions(vocab, 'document_type')} />
              </div>
            )}
            <DocumentList documents={documents} projectId={project.id} typeLabels={vocabLabels(vocab, 'document_type')} readOnly={!canEdit} />
          </Section>

          <Section
            title="Regras e requisitos"
            description="O que o edital ou o termo exige. Marque como atendido conforme for cumprindo."
            action={canEdit ? <RequirementForm projectId={project.id} /> : undefined}
          >
            <RequirementList requirements={requirements} projectId={project.id} readOnly={!canEdit} />
          </Section>

          {canEdit && (
            <Section title="Ler documento com IA" description="A IA sugere regras a partir de um PDF anexado. Você revisa antes de salvar.">
              <AIAnalysisPanel projectId={project.id} documents={documents} />
            </Section>
          )}
        </>
      ),
    },
  ];

  return (
    <div className="max-w-5xl space-y-6">
      {!canEdit && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          Você está em modo de consulta. Para cadastrar ou alterar informações deste projeto, fale com o administrador ou gestor da sua instituição.
        </p>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="mb-1 flex flex-wrap items-center gap-3">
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
          {canEdit && (
            <>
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
            </>
          )}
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
          <Link
            href={`/prestacao-de-contas/${project.id}`}
            className="flex items-center gap-1.5 rounded-md border border-brand bg-brand-50 px-3 py-1.5 text-xs font-medium text-brand-dark hover:bg-brand-50/70"
            title="Documentos de prestação de contas no modelo do financiador"
          >
            <FileText size={14} />
            Prestação de contas
          </Link>
          <ProjectHistoryButton>
            <ProjectTimeline events={timeline} />
          </ProjectHistoryButton>
          {canEdit && <DeleteProjectButton projectId={project.id} projectCode={project.code} />}
        </div>
      </div>

      <ProjectTabs tabs={tabs} />
    </div>
  );
}
