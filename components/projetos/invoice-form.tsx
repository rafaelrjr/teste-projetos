'use client';

import { MaskedInput } from '@/components/ui/masked-input';

import { useActionState, useRef, useState } from 'react';
import { Plus, X, Trash2 } from 'lucide-react';
import { createInvoice, type InvoiceFormState, type InvoiceItemInput } from '@/lib/actions/notas-fiscais';
import { CurrencyInput } from '@/components/ui/currency-input';
import { enqueueOffline } from '@/lib/offline/queue';
import type { BudgetItem } from '@/lib/types/projeto';

function formatCurrency(value: number) {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

type ItemRow = { budget_item_id: string; new_item_name: string; quantity: string; unit_value: string };

const NEW_ITEM_VALUE = 'novo';

export function InvoiceForm({
  projectId,
  budgetItems,
}: {
  projectId: string;
  budgetItems: BudgetItem[];
}) {
  const [open, setOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [itemRows, setItemRows] = useState<ItemRow[]>([]);
  const [invoiceValue, setInvoiceValue] = useState('');

  const [state, formAction, pending] = useActionState<InvoiceFormState, FormData>(
    async (prevState, formData) => {
      // Linha preenchida pela metade: avisa, em vez de ignorar o item sem dizer nada.
      if (itemRows.some((r) => (r.budget_item_id || r.unit_value) && !(r.budget_item_id && r.quantity && r.unit_value))) {
        return { error: 'Há um item incompleto: escolha o item e informe quantidade e valor, ou remova a linha.' };
      }
      const items: InvoiceItemInput[] = itemRows
        .filter((r) => r.budget_item_id && r.quantity && r.unit_value)
        .map((r) => ({
          budget_item_id: r.budget_item_id,
          new_item_name: r.budget_item_id === NEW_ITEM_VALUE ? r.new_item_name : undefined,
          quantity: Number(r.quantity),
          unit_value: Number(r.unit_value),
        }));
      formData.set('items_json', JSON.stringify(items));

      const label = `${formData.get('supplier_name') ?? ''}${formData.get('invoice_number') ? ` · NF ${formData.get('invoice_number')}` : ''}`;
      const saveOffline = async (): Promise<InvoiceFormState> => {
        await enqueueOffline('nota', projectId, label, formData);
        formRef.current?.reset();
        setItemRows([]);
        setInvoiceValue('');
        setOpen(false);
        return { message: 'Sem sinal: a nota foi salva neste aparelho e será enviada quando a conexão voltar.' };
      };
      // Sem sinal: guarda no aparelho (arquivo da nota incluído) e envia depois, sozinho.
      if (!navigator.onLine) return saveOffline();

      let result: InvoiceFormState;
      try {
        result = await createInvoice(prevState, formData);
      } catch {
        if (!navigator.onLine) return saveOffline();
        return { error: 'Falha de conexão ou arquivo grande demais. Tente de novo.' };
      }
      if (result.message) {
        formRef.current?.reset();
        setItemRows([]);
        setInvoiceValue('');
        setOpen(false);
      }
      return result;
    },
    {}
  );

  function addRow() {
    setItemRows((prev) => [...prev, { budget_item_id: '', new_item_name: '', quantity: '1', unit_value: '' }]);
  }

  function updateRow(index: number, patch: Partial<ItemRow>) {
    setItemRows((prev) => prev.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  }

  function removeRow(index: number) {
    setItemRows((prev) => prev.filter((_, i) => i !== index));
  }

  const itemsTotal = itemRows.reduce((sum, r) => sum + (Number(r.quantity) || 0) * (Number(r.unit_value) || 0), 0);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-1.5 rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
      >
        <Plus size={14} />
        Nova nota fiscal
      </button>
    );
  }

  return (
    <form ref={formRef} action={formAction} className="rounded-2xl border border-gray-200 bg-gray-50 p-4">
      <input type="hidden" name="project_id" value={projectId} />

      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-medium text-gray-800">Nova nota fiscal</h3>
        <button type="button" onClick={() => setOpen(false)} className="text-gray-400 hover:text-gray-700">
          <X size={16} />
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-medium text-gray-600">Fornecedor</label>
          <input aria-label="Fornecedor"
            name="supplier_name"
            required
            className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm"
          />
          {state.errors?.supplier_name && (
            <p className="mt-1 text-xs text-status-danger">{state.errors.supplier_name[0]}</p>
          )}
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">CNPJ/CPF (opcional)</label>
          <MaskedInput aria-label="CNPJ/CPF (opcional)"
            name="supplier_document"
            mask="cpfcnpj"
            className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Número da NF</label>
          <input aria-label="Número da NF"
            name="invoice_number"
            className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Data de emissão</label>
          <input aria-label="Data de emissão"
            name="issue_date"
            type="date"
            className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Valor total da NF (R$)</label>
          <CurrencyInput
            name="value"
            value={invoiceValue}
            onChange={setInvoiceValue}
            required
            className="w-full rounded-md border border-gray-300 bg-white py-1.5 pr-2 text-sm"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-medium text-gray-600">
            Arquivo da NF (PDF ou imagem, opcional)
          </label>
          <input aria-label="Arquivo da NF (PDF ou imagem, opcional)"
            type="file"
            name="file"
            accept=".pdf,.jpg,.jpeg,.png,.webp"
            className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm file:mr-2 file:rounded file:border-0 file:bg-gray-100 file:px-2 file:py-1 file:text-xs"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-medium text-gray-600">Observações</label>
          <input aria-label="Observações"
            name="notes"
            className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm"
          />
        </div>
      </div>

      {/* Itens cobertos por esta NF */}
      <div className="mt-4 rounded-lg border border-gray-200 bg-white p-3">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-xs font-semibold text-gray-700">
            Itens do orçamento cobertos por esta NF
          </p>
          <button
            type="button"
            onClick={addRow}
            className="flex items-center gap-1 text-xs font-medium text-brand hover:underline"
          >
            <Plus size={12} />
            Vincular item
          </button>
        </div>

        {itemRows.length === 0 && (
          <p className="text-xs text-gray-400">
            Nenhum item vinculado ainda. Uma NF pode cobrir vários itens — vincule quantos precisar,
            informando a quantidade e o valor de cada um; isso já dá baixa na execução automaticamente.
          </p>
        )}

        <div className="space-y-2">
          {itemRows.map((row, i) => (
            <div key={i} className="space-y-1.5 rounded-md bg-gray-50 p-1.5">
              <div className="grid grid-cols-12 items-center gap-1.5">
                <select
                  value={row.budget_item_id}
                  onChange={(e) => updateRow(i, { budget_item_id: e.target.value })}
                  className="col-span-6 rounded-md border border-gray-300 px-1.5 py-1 text-xs"
                >
                  <option value="">Selecione o item...</option>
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
                  value={row.quantity}
                  onChange={(e) => updateRow(i, { quantity: e.target.value })}
                  className="col-span-2 rounded-md border border-gray-300 px-1.5 py-1 text-xs"
                />
                <div className="col-span-3">
                  <CurrencyInput
                    value={row.unit_value}
                    onChange={(v) => updateRow(i, { unit_value: v })}
                    className="w-full rounded-md border border-gray-300 py-1 pr-1.5 text-xs"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => removeRow(i)}
                  className="col-span-1 flex justify-center text-gray-400 hover:text-status-danger"
                >
                  <Trash2 size={13} />
                </button>
              </div>
              {row.budget_item_id === NEW_ITEM_VALUE && (
                <input
                  type="text"
                  placeholder="Descrição do item não previsto (ex: Cabo de rede 5m)"
                  value={row.new_item_name}
                  onChange={(e) => updateRow(i, { new_item_name: e.target.value })}
                  className="w-full rounded-md border border-status-warn/40 bg-status-warn/5 px-1.5 py-1 text-xs"
                />
              )}
            </div>
          ))}
        </div>

        {itemRows.length > 0 && (
          <p className="mt-2 text-right text-xs text-gray-500">
            Soma dos itens vinculados: <strong>{formatCurrency(itemsTotal)}</strong>
            {' — '}confira se bate com o valor total da NF acima (pequenas diferenças, como frete, são
            normais).
          </p>
        )}
      </div>

      {state.error && <p className="mt-2 text-xs text-status-danger">{state.error}</p>}

      <button
        type="submit"
        disabled={pending}
        className="mt-3 rounded-md bg-brand px-4 py-1.5 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-50"
      >
        {pending ? 'Salvando...' : 'Salvar nota fiscal'}
      </button>
    </form>
  );
}
