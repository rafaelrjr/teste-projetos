'use client';

import { useActionState, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { createBudgetItem, type BudgetItemFormState } from '@/lib/actions/orcamento';
import { CurrencyInput } from '@/components/ui/currency-input';

type Option = { value: string; label: string };

export function BudgetItemForm({ projectId, categoryOptions }: { projectId: string; categoryOptions: Option[] }) {
  const [open, setOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [unitValuePlanned, setUnitValuePlanned] = useState('');

  const [state, formAction, pending] = useActionState<BudgetItemFormState, FormData>(
    async (prevState, formData) => {
      const result = await createBudgetItem(prevState, formData);
      if (result.message) {
        formRef.current?.reset();
        setUnitValuePlanned('');
        setOpen(false);
      }
      return result;
    },
    {}
  );

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-1.5 rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
      >
        <Plus size={14} />
        Adicionar item
      </button>
    );
  }

  return (
    <form
      ref={formRef}
      action={formAction}
      className="rounded-lg border border-gray-200 bg-gray-50 p-4"
    >
      <input type="hidden" name="project_id" value={projectId} />

      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-medium text-gray-800">Novo item</h3>
        <button type="button" onClick={() => setOpen(false)} className="text-gray-400 hover:text-gray-700">
          <X size={16} />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-medium text-gray-600">Nome do item</label>
          <input aria-label="Nome do item"
            name="item_name"
            required
            className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm"
          />
          {state.errors?.item_name && (
            <p className="mt-1 text-xs text-status-danger">{state.errors.item_name[0]}</p>
          )}
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Categoria</label>
          <select aria-label="Categoria"
            name="category"
            className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm"
          >
            {categoryOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Unidade</label>
          <input aria-label="Unidade"
            name="unit"
            placeholder="un, kg, m²..."
            className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Quantidade prevista</label>
          <input aria-label="Quantidade prevista"
            name="quantity_planned"
            type="number"
            step="0.01"
            required
            className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Valor unitário previsto (R$)</label>
          <CurrencyInput
            name="unit_value_planned"
            value={unitValuePlanned}
            onChange={setUnitValuePlanned}
            required
            className="w-full rounded-md border border-gray-300 bg-white py-1.5 pr-2 text-sm"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-medium text-gray-600">Observações (opcional)</label>
          <input aria-label="Observações (opcional)"
            name="notes"
            className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm"
          />
        </div>
      </div>

      {state.error && <p className="mt-2 text-xs text-status-danger">{state.error}</p>}

      <button
        type="submit"
        disabled={pending}
        className="mt-3 rounded-md bg-brand px-4 py-1.5 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-50"
      >
        {pending ? 'Salvando...' : 'Salvar item'}
      </button>
    </form>
  );
}
