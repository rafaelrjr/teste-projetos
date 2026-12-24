import { getProjectById } from '@/lib/actions/projetos';
import { formatDocument, formatPhone } from '@/lib/utils/masks';
import { getOrganizationSettings } from '@/lib/actions/configuracoes';
import { getVocabulary } from '@/lib/actions/vocabulario';
import { vocabLabels } from '@/lib/vocabulary';
import { buildReceiptRows, receiptDeclarationTitle, type ReceiptSelection } from '@/lib/utils/receipt-declaration';
import { getPublicLogoUrl } from '@/lib/utils/logo';
import { PrintActionBar } from '@/components/layout/print-action-bar';
import { notFound } from 'next/navigation';
import type { Invoice, InvoiceItem, BudgetItem } from '@/lib/types/projeto';

function formatCurrency(value: number) {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function formatDate(dateStr: string) {
  return new Date(`${dateStr}T00:00:00`).toLocaleDateString('pt-BR');
}

// A seleção de quais notas entram e a data de recebimento de cada uma
// viaja pela própria URL (definida na tela do projeto, antes de abrir
// esta página) — mas os dados que aparecem no documento (fornecedor,
// valor, item) sempre vêm direto do banco a partir do ID da nota, nunca
// do texto da URL, então não tem como alguém adulterar um valor só
// editando o link.
function parseSelections(raw: string | undefined): ReceiptSelection[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (s): s is ReceiptSelection => typeof s?.invoiceId === 'string' && typeof s?.date === 'string'
    );
  } catch {
    return [];
  }
}

export default async function DeclaracaoRecebimentoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ items?: string }>;
}) {
  const { id } = await params;
  const { items } = await searchParams;

  const project = await getProjectById(id).catch((err) => {
    console.error('Erro ao buscar projeto:', err);
    return null;
  });
  if (!project) notFound();

  const selections = parseSelections(items);
  const invoices = (project.invoices ?? []) as (Invoice & { invoice_items?: InvoiceItem[] })[];
  const budgetItems = (project.budget_items ?? []) as BudgetItem[];
  const rows = buildReceiptRows(invoices, budgetItems, selections);
  const orgSettings = await getOrganizationSettings().catch(() => null);
  const termTypeLabels = vocabLabels(await getVocabulary(), 'term_type');
  const logoUrl = getPublicLogoUrl(orgSettings?.logo_path ?? null);

  if (!project.term_number) {
    return (
      <div className="mx-auto max-w-2xl p-8 text-sm text-gray-600">
        Este projeto ainda não tem o número do termo cadastrado. Preencha esse campo no projeto antes de gerar a
        declaração de recebimento.
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="mx-auto max-w-2xl p-8 text-sm text-gray-600">
        Nenhuma nota fiscal foi selecionada para esta declaração. Volte ao projeto e gere a declaração novamente.
      </div>
    );
  }

  return (
    <div>
      <PrintActionBar projectId={project.id} title="Declaração de Recebimento" />

      <div className="mx-auto max-w-4xl bg-white p-8 text-sm print:p-0">
        <div className="mb-0 border-2 border-gray-900 text-center">
          <h1 className="flex items-center justify-center gap-2 border-b border-gray-900 px-3 py-3 text-lg font-bold uppercase">
            {logoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoUrl} alt="Logo" className="h-10 w-10 shrink-0 object-contain" />
            )}
            <span>{receiptDeclarationTitle(project.term_type, project.term_number, termTypeLabels)}</span>
          </h1>
          <div className="space-y-0.5 px-3 py-2 text-xs font-semibold">
            <p>
              {orgSettings?.company_name ?? 'Instituição'}
              {orgSettings?.cnpj ? `  CNPJ: ${formatDocument(orgSettings.cnpj)}` : ''}
            </p>
            {orgSettings?.address && <p>{orgSettings.address}</p>}
            {orgSettings?.email && <p>E-mail: {orgSettings.email}</p>}
            {orgSettings?.phone && <p>Telefone: {formatPhone(orgSettings.phone)}</p>}
          </div>
        </div>

        <table className="w-full border-2 border-t-0 border-gray-900 text-xs">
          <thead>
            <tr className="font-bold uppercase">
              <th className="border border-gray-900 px-2 py-2">Fornecedor</th>
              <th className="border border-gray-900 px-2 py-2">Item</th>
              <th className="border border-gray-900 px-2 py-2">Nº NF</th>
              <th className="border border-gray-900 px-2 py-2">Valor</th>
              <th className="border border-gray-900 px-2 py-2">Data</th>
              <th className="border border-gray-900 px-2 py-2">Assinatura do recebedor</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>
                <td className="border border-gray-900 px-2 py-3">{row.supplierName}</td>
                <td className="border border-gray-900 px-2 py-3">{row.itemDescription}</td>
                <td className="border border-gray-900 px-2 py-3 text-center">{row.invoiceNumber}</td>
                <td className="border border-gray-900 px-2 py-3 text-center">{formatCurrency(row.value)}</td>
                <td className="border border-gray-900 px-2 py-3 text-center">{formatDate(row.date)}</td>
                <td className="border border-gray-900 px-2 py-3"></td>
              </tr>
            ))}
          </tbody>
        </table>

        <p className="mt-6 font-semibold">
          DECLARO QUE RECEBI AS MERCADORIAS DESCRITAS NAS NOTAS FISCAIS ACIMA RELACIONADAS.
        </p>
      </div>
    </div>
  );
}
