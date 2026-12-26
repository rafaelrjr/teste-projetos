'use client';
import { enqueueOffline } from '@/lib/offline/queue';

import { useState, useEffect, useTransition } from 'react';
import { FileText, Download, Trash2, CircleDollarSign, Receipt, ChevronDown, ChevronUp, Plus } from 'lucide-react';
import {
  getInvoiceFileUrl,
  markInvoiceAsPaid,
  revertInvoiceToPending,
  deleteInvoice,
  addInvoiceItem,
  removeInvoiceItem,
  type InvoiceFormState,
} from '@/lib/actions/notas-fiscais';
import type { Invoice, InvoiceItem, BudgetItem } from '@/lib/types/projeto';
import { CurrencyInput } from '@/components/ui/currency-input';

function formatCurrency(value: number) {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

type InvoiceWithItems = Invoice & { invoice_items?: InvoiceItem[] };

export function InvoiceList({
  invoices,
  budgetItems,
  projectId,
  readOnly = false,
}: {
  invoices: InvoiceWithItems[];
  budgetItems: BudgetItem[];
  projectId: string;
  readOnly?: boolean;
}) {
  const [items, setItems] = useState(invoices);
  useEffect(() => setItems(invoices), [invoices]);
  const [payingId, setPayingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function itemName(budgetItemId: string) {
    return budgetItems.find((b) => b.id === budgetItemId)?.item_name ?? 'Item removido';
  }

  async function handleDownload(filePath: string | null) {
    if (!filePath) return;
    const url = await getInvoiceFileUrl(filePath);
    if (url) window.open(url, '_blank');
    else alert('Não foi possível gerar o link do arquivo.');
  }

  function handleDelete(invoice: Invoice) {
    if (!confirm(`Remover a nota fiscal de "${invoice.supplier_name}"? Isso também desfaz a baixa nos itens vinculados.`)) return;
    startTransition(async () => {
      const result = await deleteInvoice(invoice.id, projectId);
      if (result.error) {
        alert(result.error);
      } else {
        setItems((prev) => prev.filter((i) => i.id !== invoice.id));
      }
    });
  }

  function handleMarkPaid(invoice: Invoice, paymentDate: string, proofFile: File | null) {
    startTransition(async () => {
      const formData = new FormData();
      formData.set('invoice_id', invoice.id);
      formData.set('project_id', projectId);
      formData.set('payment_date', paymentDate);
      if (proofFile) formData.set('proof_file', proofFile);

      const saveOffline = async () => {
        await enqueueOffline('comprovante', projectId, `NF ${invoice.invoice_number ?? ''} ${invoice.supplier_name ?? ''}`.trim(), formData);
        setItems((prev) => prev.map((i) => (i.id === invoice.id ? { ...i, payment_status: 'pago', payment_date: paymentDate } : i)));
        setPayingId(null);
        alert('Sem sinal: o pagamento foi salvo neste aparelho e será enviado quando a conexão voltar.');
      };
      if (!navigator.onLine) return saveOffline();

      let result: InvoiceFormState;
      try {
        result = await markInvoiceAsPaid({}, formData);
      } catch {
        if (!navigator.onLine) return saveOffline();
        alert('Falha de conexão ou arquivo grande demais. Tente de novo.');
        return;
      }
      if (result.error) {
        alert(result.error);
        return;
      }
      setItems((prev) =>
        prev.map((i) =>
          i.id === invoice.id ? { ...i, payment_status: 'pago', payment_date: paymentDate } : i
        )
      );
      setPayingId(null);
    });
  }

  function handleRemoveLink(invoiceItemId: string) {
    if (!confirm('Remover este item da nota fiscal? A execução dele será ajustada.')) return;
    startTransition(async () => {
      const result = await removeInvoiceItem(invoiceItemId, projectId);
      if (result.error) alert(result.error);
    });
  }

  function handleRevert(invoice: Invoice) {
    if (!confirm('Reverter este pagamento para "pendente"? O comprovante atual será removido.')) return;
    startTransition(async () => {
      const result = await revertInvoiceToPending(invoice.id, projectId);
      if (result.error) {
        alert(result.error);
        return;
      }
      setItems((prev) =>
        prev.map((i) => (i.id === invoice.id ? { ...i, payment_status: 'pendente', payment_date: null, payment_proof_path: null } : i))
      );
      setPayingId(null);
    });
  }

  if (items.length === 0) {
    return <p className="text-sm text-gray-400">Nenhuma nota fiscal cadastrada ainda.</p>;
  }

  return (
    <div className="space-y-2">
      {items.map((invoice) => {
        const invoiceItems = invoice.invoice_items ?? [];
        const isExpanded = expandedId === invoice.id;

        return (
          <div key={invoice.id} className="rounded-2xl border border-gray-200 bg-white p-3 text-sm">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setExpandedId(isExpanded ? null : invoice.id)}
                className="flex flex-1 items-center gap-2 overflow-hidden text-left"
              >
                <FileText size={16} className="shrink-0 text-gray-400" />
                <div className="overflow-hidden">
                  <p className="truncate text-gray-700">
                    {invoice.supplier_name}
                    {invoice.invoice_number ? ` — NF ${invoice.invoice_number}` : ''}
                  </p>
                  <p className="truncate text-xs text-gray-400">
                    {formatCurrency(invoice.value)}
                    {invoiceItems.length > 0
                      ? ` · ${invoiceItems.length} item(ns) vinculado(s)`
                      : ' · nenhum item vinculado'}
                  </p>
                </div>
                {invoiceItems.length > 0 &&
                  (isExpanded ? (
                    <ChevronUp size={14} className="shrink-0 text-gray-400" />
                  ) : (
                    <ChevronDown size={14} className="shrink-0 text-gray-400" />
                  ))}
              </button>

              <div className="flex shrink-0 items-center gap-3 pl-2">
                <span
                  className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${
                    invoice.payment_status === 'pago'
                      ? 'bg-status-ok/10 text-status-ok'
                      : 'bg-status-danger/10 text-status-danger'
                  }`}
                >
                  {invoice.payment_status === 'pago' ? 'Pago' : 'Pendente'}
                </span>

                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => setPayingId(payingId === invoice.id ? null : invoice.id)}
                    className={invoice.payment_status === 'pago' ? 'text-status-ok hover:opacity-70' : 'text-gray-500 hover:text-gray-900'}
                    title={invoice.payment_status === 'pago' ? 'Editar pagamento' : 'Registrar pagamento'}
                  >
                    <CircleDollarSign size={16} />
                  </button>
                )}

                {invoice.file_path && (
                  <button
                    type="button"
                    onClick={() => handleDownload(invoice.file_path)}
                    className="text-gray-500 hover:text-gray-900"
                    title="Baixar NF" aria-label="Baixar NF">
                    <Download size={16} />
                  </button>
                )}

                {invoice.payment_proof_path && (
                  <button
                    type="button"
                    onClick={() => handleDownload(invoice.payment_proof_path)}
                    className="text-status-ok hover:opacity-70"
                    title="Baixar comprovante de pagamento" aria-label="Baixar comprovante de pagamento">
                    <Receipt size={16} />
                  </button>
                )}

                {!readOnly && (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleDelete(invoice)}
                    className="text-gray-400 hover:text-status-danger disabled:opacity-50"
                    title="Remover" aria-label="Remover">
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </div>

            {isExpanded && (
              <div className="mt-3 space-y-1.5 border-t border-gray-100 pt-3">
                {invoiceItems.map((ii) => (
                  <div key={ii.id} className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-1.5 text-xs">
                    <span className="text-gray-700">
                      {itemName(ii.budget_item_id)} — {ii.quantity} x {formatCurrency(ii.unit_value)}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-gray-800">{formatCurrency(ii.total_value)}</span>
                      {!readOnly && (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleRemoveLink(ii.id)}
                          className="text-gray-400 hover:text-status-danger disabled:opacity-50"
                          title="Desvincular" aria-label="Desvincular">
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                {!readOnly && (
                  <AddInvoiceItemInline
                    invoiceId={invoice.id}
                    projectId={projectId}
                    budgetItems={budgetItems}
                    disabled={isPending}
                  />
                )}
              </div>
            )}

            {!readOnly && payingId === invoice.id && (
              <MarkPaidInline
                disabled={isPending}
                initialDate={invoice.payment_date}
                isEditing={invoice.payment_status === 'pago'}
                onCancel={() => setPayingId(null)}
                onConfirm={(date, file) => handleMarkPaid(invoice, date, file)}
                onRevert={invoice.payment_status === 'pago' ? () => handleRevert(invoice) : undefined}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

const NEW_ITEM_VALUE = 'novo';

function AddInvoiceItemInline({
  invoiceId,
  projectId,
  budgetItems,
  disabled,
}: {
  invoiceId: string;
  projectId: string;
  budgetItems: BudgetItem[];
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [budgetItemId, setBudgetItemId] = useState('');
  const [newItemName, setNewItemName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitValue, setUnitValue] = useState('');
  const [isPending, startTransition] = useTransition();

  function handleAdd() {
    if (!budgetItemId || !quantity || !unitValue) return;
    if (budgetItemId === NEW_ITEM_VALUE && !newItemName.trim()) return;
    startTransition(async () => {
      const result = await addInvoiceItem(invoiceId, projectId, {
        budget_item_id: budgetItemId,
        new_item_name: budgetItemId === NEW_ITEM_VALUE ? newItemName : undefined,
        quantity: Number(quantity),
        unit_value: Number(unitValue),
      });
      if (result.error) {
        alert(result.error);
        return;
      }
      setOpen(false);
      setBudgetItemId('');
      setNewItemName('');
      setQuantity('1');
      setUnitValue('');
    });
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={disabled}
        className="flex items-center gap-1 text-xs font-medium text-brand hover:underline disabled:opacity-50"
      >
        <Plus size={12} />
        Vincular outro item
      </button>
    );
  }

  return (
    <div className="space-y-1.5 pt-1">
      <div className="grid grid-cols-12 items-center gap-1.5">
        <select
          value={budgetItemId}
          onChange={(e) => setBudgetItemId(e.target.value)}
          className="col-span-6 rounded-md border border-gray-300 px-1.5 py-1 text-xs"
        >
          <option value="">Selecione...</option>
          {budgetItems.map((item) => (
            <option key={item.id} value={item.id}>
              {item.item_name}
            </option>
          ))}
          <option value={NEW_ITEM_VALUE}>+ Outro (item não previsto)</option>
        </select>
        <input
          type="number"
          step="0.01"
          placeholder="Qtd."
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          className="col-span-2 rounded-md border border-gray-300 px-1.5 py-1 text-xs"
        />
        <div className="col-span-3">
          <CurrencyInput
            value={unitValue}
            onChange={setUnitValue}
            className="w-full rounded-md border border-gray-300 py-1 pr-1.5 text-xs"
          />
        </div>
        <button
          type="button"
          onClick={handleAdd}
          disabled={isPending}
          className="col-span-1 flex justify-center text-status-ok disabled:opacity-50"
          title="Confirmar" aria-label="Confirmar">
          <Plus size={14} />
        </button>
      </div>
      {budgetItemId === NEW_ITEM_VALUE && (
        <input
          type="text"
          placeholder="Descrição do item não previsto"
          value={newItemName}
          onChange={(e) => setNewItemName(e.target.value)}
          className="w-full rounded-md border border-status-warn/40 bg-status-warn/5 px-1.5 py-1 text-xs"
        />
      )}
    </div>
  );
}

function MarkPaidInline({
  disabled,
  initialDate,
  isEditing,
  onCancel,
  onConfirm,
  onRevert,
}: {
  disabled: boolean;
  initialDate?: string | null;
  isEditing?: boolean;
  onCancel: () => void;
  onConfirm: (paymentDate: string, proofFile: File | null) => void;
  onRevert?: () => void;
}) {
  const [date, setDate] = useState(initialDate ?? new Date().toLocaleDateString('sv-SE'));
  const [file, setFile] = useState<File | null>(null);

  return (
    <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-gray-100 pt-3">
      <div>
        <label className="mb-1 block text-xs font-medium text-gray-600">Data do pagamento</label>
        <input aria-label="Data do pagamento"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="rounded-md border border-gray-300 px-2 py-1 text-xs"
        />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-gray-600">
          {isEditing ? 'Substituir comprovante (opcional)' : 'Comprovante (opcional)'}
        </label>
        <input
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,.webp"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className="text-xs"
        />
      </div>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onConfirm(date, file)}
        className="rounded-md bg-status-ok px-3 py-1 text-xs font-medium text-white disabled:opacity-50"
      >
        {isEditing ? 'Salvar alterações' : 'Confirmar pagamento'}
      </button>
      <button type="button" onClick={onCancel} className="text-xs text-gray-500 hover:text-gray-800">
        Cancelar
      </button>
      {onRevert && (
        <button
          type="button"
          disabled={disabled}
          onClick={onRevert}
          className="text-xs text-status-danger hover:underline disabled:opacity-50"
        >
          Reverter para pendente
        </button>
      )}
    </div>
  );
}
