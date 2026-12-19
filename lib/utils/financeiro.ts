import type { BudgetItem, Invoice, InvoiceItem } from '@/lib/types/projeto';

type InvoiceWithItems = Pick<Invoice, 'value' | 'payment_status'> & { invoice_items?: Pick<InvoiceItem, 'id'>[] };

const round2 = (n: number) => Math.round(n * 100) / 100;

// Resumo financeiro de um projeto, igual na tela e no relatório.
//  - executed: tudo que foi lançado nos itens do orçamento (vem das notas)
//  - paid / pending: valor das NOTAS pagas e ainda a pagar
//  - unlinkedCount: notas sem nenhum item vinculado (não entram em "executed")
//  - overItems: itens que passaram da quantidade ou do valor previstos
export function summarizeFinance(budgetItems: BudgetItem[], invoices: InvoiceWithItems[]) {
  const planned = round2(budgetItems.reduce((s, i) => s + i.quantity_planned * i.unit_value_planned, 0));
  const executed = round2(budgetItems.reduce((s, i) => s + i.total_value_executed, 0));
  const paid = round2(invoices.filter((i) => i.payment_status === 'pago').reduce((s, i) => s + Number(i.value), 0));
  const pending = round2(invoices.filter((i) => i.payment_status !== 'pago').reduce((s, i) => s + Number(i.value), 0));
  const unlinkedCount = invoices.filter((i) => (i.invoice_items ?? []).length === 0).length;
  const overItems = budgetItems.filter(
    (i) =>
      i.quantity_planned > 0 &&
      (i.quantity_executed > i.quantity_planned ||
        i.total_value_executed > round2(i.quantity_planned * i.unit_value_planned) + 0.005)
  );
  return { planned, executed, paid, pending, unlinkedCount, overItems };
}

// Percentual exibido: sem arredondar para cima (99,6% não vira 100%).
export function percentOf(part: number, total: number): number {
  return total > 0 ? Math.floor((part / total) * 100) : 0;
}
