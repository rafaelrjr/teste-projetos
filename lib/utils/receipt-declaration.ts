import type { Invoice, InvoiceItem, BudgetItem } from '@/lib/types/projeto';

export type ReceiptSelection = {
  invoiceId: string;
  date: string; // yyyy-mm-dd, editável pelo usuário
};

export type ReceiptRow = {
  supplierName: string;
  itemDescription: string;
  invoiceNumber: string;
  value: number;
  date: string;
};

// Monta "Termo de Fomento 025/2026" (tipo do termo + número) — se o tipo
// não estiver cadastrado, cai para só o número, pra não deixar o título
// com um rótulo em branco estranho.
export function receiptDeclarationTitle(termType: string | null, termNumber: string, termTypeLabels: Record<string, string>) {
  const typeLabel = termType ? termTypeLabels[termType] ?? null : null;
  return `DECLARAÇÃO DE RECEBIMENTO DE MERCADORIAS - ${typeLabel ? `${typeLabel} ` : ''}${termNumber}.`;
}

// Monta as linhas do documento a partir das notas fiscais selecionadas.
// De propósito, recebe só o ID da nota + a data escolhida (não recebe
// nome do fornecedor/valor "prontos" vindos do navegador) — os dados que
// vão para o documento oficial sempre vêm direto do banco, nunca de texto
// que passou pela URL ou por um formulário, pra não dar brecha de alguém
// alterar um valor antes de gerar o PDF/Excel.
export function buildReceiptRows(
  invoices: (Invoice & { invoice_items?: InvoiceItem[] })[],
  budgetItems: BudgetItem[],
  selections: ReceiptSelection[]
): ReceiptRow[] {
  const itemNameById = new Map(budgetItems.map((b) => [b.id, b.item_name]));
  const invoiceById = new Map(invoices.map((inv) => [inv.id, inv]));

  const rows: ReceiptRow[] = [];
  for (const sel of selections) {
    const invoice = invoiceById.get(sel.invoiceId);
    if (!invoice) continue;

    const invoiceItems = invoice.invoice_items ?? [];
    const itemDescription =
      invoiceItems.length > 0
        ? invoiceItems
            .map((it) => `${it.quantity}x ${itemNameById.get(it.budget_item_id) ?? 'Item removido'}`)
            .join('; ')
        : '—';

    rows.push({
      supplierName: invoice.supplier_name,
      itemDescription,
      invoiceNumber: invoice.invoice_number ?? '—',
      value: invoice.value,
      date: sel.date,
    });
  }
  return rows;
}
