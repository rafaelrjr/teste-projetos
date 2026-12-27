'use client';

import { useState, useEffect, useTransition } from 'react';
import { Trash2, Check, X, ListChecks, Lock } from 'lucide-react';
import { updateBudgetItem, deleteBudgetItem } from '@/lib/actions/orcamento';
import { CurrencyInput } from '@/components/ui/currency-input';
import type { BudgetItem } from '@/lib/types/projeto';

function formatCurrency(value: number) {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

type Option = { value: string; label: string };

export function BudgetItemList({
  items,
  projectId,
  categoryLabels,
  categoryOptions,
  readOnly = false,
}: {
  items: BudgetItem[];
  projectId: string;
  categoryLabels: Record<string, string>;
  categoryOptions: Option[];
  readOnly?: boolean;
}) {
  const [localItems, setLocalItems] = useState(items);
  useEffect(() => setLocalItems(items), [items]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleDelete(item: BudgetItem) {
    if (!confirm(`Remover o item "${item.item_name}"?`)) return;
    startTransition(async () => {
      const result = await deleteBudgetItem(item.id, projectId);
      if (result.error) {
        alert(result.error);
      } else {
        setLocalItems((prev) => prev.filter((i) => i.id !== item.id));
      }
    });
  }

  function handleSavePlanned(
    item: BudgetItem,
    data: { item_name: string; category: string; unit: string; quantity_planned: number; unit_value_planned: number }
  ) {
    startTransition(async () => {
      const formData = new FormData();
      formData.set('item_id', item.id);
      formData.set('project_id', projectId);
      formData.set('item_name', data.item_name);
      formData.set('category', data.category);
      formData.set('unit', data.unit);
      formData.set('quantity_planned', String(data.quantity_planned));
      formData.set('unit_value_planned', String(data.unit_value_planned));

      const result = await updateBudgetItem({}, formData);
      if (result.error) {
        alert(result.error);
        return;
      }
      setLocalItems((prev) =>
        prev.map((i) =>
          i.id === item.id
            ? {
                ...i,
                item_name: data.item_name,
                category: data.category,
                unit: data.unit || null,
                quantity_planned: data.quantity_planned,
                unit_value_planned: data.unit_value_planned,
              }
            : i
        )
      );
      setEditingId(null);
    });
  }

  return (
    <div>
      <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
        <table className="table-cards w-full text-sm md:min-w-[640px]">
          <thead className="border-b border-gray-200 bg-gray-50 text-left text-xs uppercase text-gray-500">
            <tr>
              <th className="px-4 py-2">Item</th>
              <th className="px-4 py-2">Categoria</th>
              <th className="px-4 py-2 text-right">Qtd. prevista</th>
              <th className="px-4 py-2 text-right">Valor previsto</th>
              <th className="px-4 py-2 text-right">
                <span className="inline-flex items-center gap-1">
                  Qtd. executada
                  <Lock size={11} className="text-gray-400" />
                </span>
              </th>
              <th className="px-4 py-2 text-right">
                <span className="inline-flex items-center gap-1">
                  Valor executado
                  <Lock size={11} className="text-gray-400" />
                </span>
              </th>
              {!readOnly && <th className="px-4 py-2 text-right">Ações</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {localItems.map((item) => (
              <BudgetItemRow
                key={item.id}
                item={item}
                categoryLabels={categoryLabels}
                categoryOptions={categoryOptions}
                editing={editingId === item.id}
                disabled={isPending}
                readOnly={readOnly}
                onEdit={() => setEditingId(item.id)}
                onCancelEdit={() => setEditingId(null)}
                onSave={(data) => handleSavePlanned(item, data)}
                onDelete={() => handleDelete(item)}
              />
            ))}
          </tbody>
        </table>
        {localItems.length === 0 && (
          <p className="p-4 text-center text-sm text-gray-400">Nenhum item cadastrado.</p>
        )}
      </div>
      {!readOnly && (
      <p className="mt-2 flex items-center gap-1 text-xs text-gray-400">
        <Lock size={11} />
        "Qtd. executada" e "Valor executado" são calculados automaticamente pelos itens vinculados
        às notas fiscais (seção abaixo) — vincule a NF ao item lá para dar baixa aqui. Use o ícone{' '}
        <ListChecks size={11} className="inline" /> só para corrigir nome, categoria, quantidade ou
        valor PREVISTOS, cadastrados por engano.
      </p>
      )}
    </div>
  );
}

function BudgetItemRow({
  item,
  categoryLabels,
  categoryOptions,
  editing,
  disabled,
  readOnly,
  onEdit,
  onCancelEdit,
  onSave,
  onDelete,
}: {
  item: BudgetItem;
  categoryLabels: Record<string, string>;
  categoryOptions: Option[];
  editing: boolean;
  disabled: boolean;
  readOnly: boolean;
  onEdit: () => void;
  onCancelEdit: () => void;
  onSave: (data: { item_name: string; category: string; unit: string; quantity_planned: number; unit_value_planned: number }) => void;
  onDelete: () => void;
}) {
  const [name, setName] = useState(item.item_name);
  const [category, setCategory] = useState(item.category);
  const [unit, setUnit] = useState(item.unit ?? '');
  const [qtyPlanned, setQtyPlanned] = useState(String(item.quantity_planned));
  const [unitValuePlanned, setUnitValuePlanned] = useState(String(item.unit_value_planned));

  if (editing && !readOnly) {
    return (
      <tr id={`item-${item.id}`} className="scroll-mt-24 bg-brand-50">
        <td data-primary className="px-4 py-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded border border-gray-300 px-1.5 py-0.5 text-xs"
          />
        </td>
        <td data-label="Categoria" className="px-4 py-2">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded border border-gray-300 px-1 py-0.5 text-xs"
          >
            {(categoryOptions.some((o) => o.value === item.category)
              ? categoryOptions
              : [...categoryOptions, { value: item.category, label: categoryLabels[item.category] ?? item.category }]
            ).map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </td>
        <td data-label="Qtd. prevista" className="px-4 py-2 text-right">
          <input
            type="number"
            step="0.01"
            value={qtyPlanned}
            onChange={(e) => setQtyPlanned(e.target.value)}
            className="w-16 rounded border border-gray-300 px-1 py-0.5 text-right text-xs"
          />
        </td>
        <td data-label="Valor unitário previsto" className="px-4 py-2 text-right">
          <CurrencyInput
            value={unitValuePlanned}
            onChange={setUnitValuePlanned}
            className="w-24 rounded border border-gray-300 py-0.5 pr-1 text-right text-xs"
          />
        </td>
        <td data-label="Qtd. executada" className="px-4 py-2 text-right text-gray-400">{item.quantity_executed}</td>
        <td data-label="Valor executado" className="px-4 py-2 text-right text-gray-400">{formatCurrency(item.total_value_executed)}</td>
        <td data-actions className="px-4 py-2">
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                if (qtyPlanned === '' || unitValuePlanned === '') return alert('Preencha a quantidade e o valor. Se for zero, digite 0.');
                onSave({ item_name: name, category, unit, quantity_planned: Number(qtyPlanned), unit_value_planned: Number(unitValuePlanned) });
              }}
              className="text-status-ok hover:opacity-70"
              title="Salvar"
            >
              <Check size={16} />
            </button>
            <button type="button" onClick={onCancelEdit} className="text-gray-400 hover:text-gray-700" title="Cancelar" aria-label="Cancelar">
              <X size={16} />
            </button>
          </div>
        </td>
      </tr>
    );
  }

  return (
    <tr id={`item-${item.id}`} className="scroll-mt-24">
      <td data-primary className="px-4 py-2 text-gray-700">{item.item_name}</td>
      <td data-label="Categoria" className="px-4 py-2 text-gray-500">{categoryLabels[item.category] ?? item.category}</td>
      <td data-label="Qtd. prevista" className="px-4 py-2 text-right text-gray-700">{item.quantity_planned}</td>
      <td data-label="Valor previsto" className="px-4 py-2 text-right text-gray-700">
        {formatCurrency(item.quantity_planned * item.unit_value_planned)}
      </td>
      {(() => {
        const over =
          item.quantity_planned > 0 &&
          (item.quantity_executed > item.quantity_planned ||
            item.total_value_executed > item.quantity_planned * item.unit_value_planned + 0.005);
        const cls = over ? 'font-semibold text-status-danger' : 'text-gray-700';
        return (
          <>
            <td data-label="Qtd. executada" className={`px-4 py-2 text-right ${cls}`} title={over ? 'Passou do previsto' : undefined}>{item.quantity_executed}</td>
            <td data-label="Valor executado" className={`px-4 py-2 text-right ${cls}`} title={over ? 'Passou do previsto' : undefined}>
              {formatCurrency(item.total_value_executed)}
            </td>
          </>
        );
      })()}
      {!readOnly && (
      <td data-actions className="px-4 py-2">
        <div className="flex items-center justify-end gap-2">
          <button type="button" onClick={onEdit} className="text-gray-400 hover:text-gray-700" title="Editar item (nome, categoria, quantidade/valor previstos)" aria-label="Editar item (nome, categoria, quantidade/valor previstos)">
            <ListChecks size={14} />
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={onDelete}
            className="text-gray-400 hover:text-status-danger"
            title="Remover item" aria-label="Remover item">
            <Trash2 size={14} />
          </button>
        </div>
      </td>
      )}
    </tr>
  );
}
