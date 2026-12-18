'use client';

import { useState } from 'react';
import Link from 'next/link';
import { FileSpreadsheet, FileDown, ClipboardList } from 'lucide-react';
import { generateReceiptDeclarationXlsx } from '@/lib/actions/declaracao-recebimento';
import { downloadBase64File } from '@/lib/utils/download-base64';
import type { Invoice, InvoiceItem, BudgetItem } from '@/lib/types/projeto';

type InvoiceWithItems = Invoice & { invoice_items?: InvoiceItem[] };

function formatCurrency(value: number) {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function todayIso() {
  return new Date().toLocaleDateString('sv-SE');
}

export function ReceiptDeclarationForm({
  projectId,
  termNumber,
  invoices,
  budgetItems,
}: {
  projectId: string;
  termNumber: string | null;
  invoices: InvoiceWithItems[];
  budgetItems: BudgetItem[];
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [dates, setDates] = useState<Record<string, string>>({});
  const [generating, setGenerating] = useState<'excel' | 'pdf' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const itemNameById = new Map(budgetItems.map((b) => [b.id, b.item_name]));

  function toggle(invoiceId: string, invoice: InvoiceWithItems) {
    setSelected((prev) => ({ ...prev, [invoiceId]: !prev[invoiceId] }));
    if (!dates[invoiceId]) {
      setDates((prev) => ({ ...prev, [invoiceId]: invoice.issue_date ?? todayIso() }));
    }
  }

  function toggleAll() {
    const allSelected = invoices.length > 0 && invoices.every((inv) => selected[inv.id]);
    if (allSelected) {
      setSelected({});
      return;
    }
    const next: Record<string, boolean> = {};
    const nextDates: Record<string, string> = { ...dates };
    for (const inv of invoices) {
      next[inv.id] = true;
      if (!nextDates[inv.id]) nextDates[inv.id] = inv.issue_date ?? todayIso();
    }
    setSelected(next);
    setDates(nextDates);
  }

  function getSelections() {
    return invoices
      .filter((inv) => selected[inv.id])
      .map((inv) => ({ invoiceId: inv.id, date: dates[inv.id] ?? todayIso() }));
  }

  async function handleExcel() {
    const selections = getSelections();
    if (selections.length === 0) {
      setError('Marque ao menos uma nota fiscal.');
      return;
    }
    setError(null);
    setGenerating('excel');
    const result = await generateReceiptDeclarationXlsx(projectId, selections);
    setGenerating(null);
    if ('error' in result) {
      setError(result.error);
      return;
    }
    downloadBase64File(
      result.base64,
      result.filename,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
  }

  function handlePdf() {
    const selections = getSelections();
    if (selections.length === 0) {
      setError('Marque ao menos uma nota fiscal.');
      return;
    }
    setError(null);
    const query = encodeURIComponent(JSON.stringify(selections));
    window.open(`/declaracao-recebimento/${projectId}?items=${query}`, '_blank');
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
      >
        <ClipboardList size={14} />
        Gerar declaração de recebimento
      </button>
    );
  }

  if (!termNumber) {
    return (
      <div className="rounded-lg border border-dashed border-gray-300 bg-gray-50 p-4 text-sm text-gray-600">
        Para gerar a declaração de recebimento, primeiro cadastre o{' '}
        <span className="font-medium">número do termo</span> nos dados do projeto (aparece no título do documento).{' '}
        <Link href={`/projetos/${projectId}/editar`} className="text-brand underline">
          Editar projeto
        </Link>
      </div>
    );
  }

  if (invoices.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-gray-300 bg-gray-50 p-4 text-sm text-gray-400">
        Nenhuma nota fiscal cadastrada ainda — cadastre as notas fiscais dos fornecedores para poder gerar a
        declaração de recebimento.
      </div>
    );
  }

  const allSelected = invoices.every((inv) => selected[inv.id]);

  return (
    <div className="rounded-lg border border-dashed border-gray-300 bg-gray-50 p-4">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-xs font-medium text-gray-600">
          Marque as notas fiscais que vão constar na declaração — os campos são preenchidos automaticamente a
          partir delas. A data de recebimento vem pré-preenchida com a data da nota, mas pode ser ajustada.
        </p>
        <button type="button" onClick={toggleAll} className="shrink-0 text-xs text-brand underline">
          {allSelected ? 'Desmarcar todas' : 'Marcar todas'}
        </button>
      </div>

      <div className="space-y-2">
        {invoices.map((invoice) => {
          const items = invoice.invoice_items ?? [];
          const itemDescription =
            items.length > 0
              ? items.map((it) => `${it.quantity}x ${itemNameById.get(it.budget_item_id) ?? 'Item removido'}`).join('; ')
              : '—';
          const isChecked = !!selected[invoice.id];

          return (
            <label
              key={invoice.id}
              className={`grid grid-cols-1 items-center gap-2 rounded-md border bg-white p-2.5 sm:grid-cols-[auto_1.4fr_1fr_0.8fr_1fr] ${
                isChecked ? 'border-brand' : 'border-gray-200'
              }`}
            >
              <input
                type="checkbox"
                checked={isChecked}
                onChange={() => toggle(invoice.id, invoice)}
                className="h-4 w-4"
              />

              <div className="overflow-hidden">
                <p className="truncate text-xs font-medium text-gray-700">{invoice.supplier_name}</p>
                <p className="truncate text-[11px] text-gray-400">{itemDescription}</p>
              </div>

              <p className="text-xs text-gray-500">
                NF {invoice.invoice_number ?? '—'} · {formatCurrency(invoice.value)}
              </p>

              <p className="text-xs text-gray-400">Data de recebimento</p>

              <input
                type="date"
                value={dates[invoice.id] ?? invoice.issue_date ?? todayIso()}
                onChange={(e) => setDates((prev) => ({ ...prev, [invoice.id]: e.target.value }))}
                disabled={!isChecked}
                className="rounded-md border border-gray-300 px-2 py-1 text-xs disabled:opacity-50"
              />
            </label>
          );
        })}
      </div>

      {error && <p className="mt-2 text-xs text-status-danger">{error}</p>}

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={handleExcel}
          disabled={generating !== null}
          className="flex items-center gap-1.5 rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-50"
        >
          <FileSpreadsheet size={15} />
          {generating === 'excel' ? 'Gerando...' : 'Baixar Excel'}
        </button>
        <button
          type="button"
          onClick={handlePdf}
          disabled={generating !== null}
          className="flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          <FileDown size={15} />
          Baixar PDF
        </button>
        <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 text-sm text-gray-500 hover:text-gray-700">
          Fechar
        </button>
      </div>
    </div>
  );
}
