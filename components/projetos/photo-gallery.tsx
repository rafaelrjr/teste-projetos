'use client';

import { useState, useEffect, useTransition } from 'react';
import { Trash2, Pencil, Check, X, Download, Loader2 } from 'lucide-react';
import { deleteProjectPhoto, updatePhotoRelatedItems, getPhotoDownloadUrls, getPhotoInvoiceNames } from '@/lib/actions/fotos';
import { downloadFilesAsZip } from '@/lib/utils/download-files';
import type { ProjectPhotoWithUrl, BudgetItem } from '@/lib/types/projeto';

const CONTEXT_LABEL: Record<string, string> = {
  antes: 'Antes',
  durante: 'Durante',
  depois: 'Depois',
  sem_contexto: '',
};

export function PhotoGallery({
  photos,
  budgetItems,
  projectId,
  projectCode,
  readOnly = false,
}: {
  photos: ProjectPhotoWithUrl[];
  budgetItems: BudgetItem[];
  projectId: string;
  projectCode: string;
  readOnly?: boolean;
}) {
  const [items, setItems] = useState(photos);
  useEffect(() => setItems(photos), [photos]);
  const [isPending, startTransition] = useTransition();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [download, setDownload] = useState<{ done: number; total: number } | null>(null);
  const [downloadMessage, setDownloadMessage] = useState<{ type: 'error' | 'warn'; text: string } | null>(null);

  // Se a galeria for atualizada (foto removida etc.), tira da seleção as fotos que não existem mais.
  useEffect(() => {
    setSelectedIds((prev) => prev.filter((id) => photos.some((p) => p.id === id)));
  }, [photos]);

  const allSelected = items.length > 0 && selectedIds.length === items.length;

  function toggleSelected(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]));
  }

  function toggleAll() {
    setSelectedIds(allSelected ? [] : items.map((p) => p.id));
  }

  async function handleDownloadSelected() {
    if (selectedIds.length === 0 || download) return;
    setDownloadMessage(null);
    setDownload({ done: 0, total: selectedIds.length });

    try {
      const result = await getPhotoDownloadUrls(projectId, selectedIds);
      if ('error' in result) {
        setDownloadMessage({ type: 'error', text: result.error });
        return;
      }

      const safeCode = projectCode.replace(/[^\w.-]+/g, '_');
      const { failed } = await downloadFilesAsZip(
        result.entries.map((e) => ({ url: e.url, fileName: e.fileName })),
        `Fotos_${safeCode}.zip`,
        (done, total) => setDownload({ done, total })
      );

      if (failed.length === result.entries.length) {
        setDownloadMessage({ type: 'error', text: 'Não foi possível baixar as fotos. Tente novamente.' });
      } else if (failed.length > 0) {
        setDownloadMessage({
          type: 'warn',
          text: `${failed.length} foto(s) não puderam ser baixadas e ficaram de fora: ${failed.join(', ')}.`,
        });
      }
    } catch {
      setDownloadMessage({
        type: 'error',
        text: 'Não foi possível baixar as fotos (falha de conexão). Tente novamente.',
      });
    } finally {
      setDownload(null);
    }
  }

  function itemNames(ids: string[]) {
    return ids
      .map((id) => budgetItems.find((b) => b.id === id)?.item_name)
      .filter((name): name is string => Boolean(name));
  }

  function handleDelete(photo: ProjectPhotoWithUrl) {
    startTransition(async () => {
      // Foto de item com nota fiscal serve de comprovação: avisa antes.
      const notes = await getPhotoInvoiceNames(photo.id).catch(() => [] as string[]);
      const question = notes.length
        ? `Esta foto comprova item com nota fiscal:\n${notes.join('\n')}\n\nA foto será apagada de vez. Excluir mesmo assim?`
        : 'Remover esta foto?';
      if (!confirm(question)) return;
      const result = await deleteProjectPhoto(photo.id, photo.file_path, projectId);
      if (result.error) {
        alert(result.error);
      } else {
        setItems((prev) => prev.filter((p) => p.id !== photo.id));
      }
    });
  }

  function handleSaveItems(photo: ProjectPhotoWithUrl, newIds: string[]) {
    startTransition(async () => {
      const result = await updatePhotoRelatedItems(photo.id, projectId, newIds);
      if (result.error) {
        alert(result.error);
        return;
      }
      setItems((prev) => prev.map((p) => (p.id === photo.id ? { ...p, budget_item_ids: newIds } : p)));
      setEditingId(null);
    });
  }

  if (items.length === 0) {
    return <p className="text-sm text-gray-400">Nenhuma foto anexada ainda.</p>;
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
        <label className="flex cursor-pointer items-center gap-2 text-gray-600">
          <input type="checkbox" checked={allSelected} onChange={toggleAll} className="h-4 w-4" />
          Selecionar todas
        </label>
        <span className="text-xs text-gray-400">
          {selectedIds.length > 0 ? `${selectedIds.length} de ${items.length} selecionada(s)` : `${items.length} foto(s)`}
        </span>
        <button
          type="button"
          onClick={handleDownloadSelected}
          disabled={selectedIds.length === 0 || download !== null}
          className="ml-auto flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          {download ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
          {download
            ? `Preparando ${download.done} de ${download.total}...`
            : selectedIds.length > 0
              ? `Baixar ${selectedIds.length} selecionada(s)`
              : 'Baixar selecionadas'}
        </button>
      </div>
      {downloadMessage && (
        <p className={`mb-3 text-xs ${downloadMessage.type === 'error' ? 'text-status-danger' : 'text-status-warn'}`}>
          {downloadMessage.text}
        </p>
      )}

    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
      {items.map((photo) => (
        <div
          key={photo.id}
          className={`group relative overflow-hidden rounded-2xl border bg-white ${
            selectedIds.includes(photo.id) ? 'border-brand ring-2 ring-brand/40' : 'border-gray-200'
          }`}
        >
          <label className="absolute left-1.5 top-1.5 z-10 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-white/90 shadow-sm">
            <input
              type="checkbox"
              checked={selectedIds.includes(photo.id)}
              onChange={() => toggleSelected(photo.id)}
              className="h-4 w-4"
              aria-label="Selecionar foto para baixar"
            />
          </label>
          {photo.url ? (
            <a href={photo.url} target="_blank" rel="noopener noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photo.url}
                alt={photo.caption ?? 'Foto de comprovação'}
                loading="lazy"
                decoding="async"
                className="h-32 w-full object-cover"
              />
            </a>
          ) : (
            <div className="flex h-32 w-full items-center justify-center bg-gray-100 text-xs text-gray-400">
              Link expirado
            </div>
          )}

          {!readOnly && (
            <div className="absolute right-1 top-1 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
              <button
                type="button"
                onClick={() => setEditingId(photo.id)}
                className="rounded-full bg-white/90 p-1 text-gray-500 shadow-sm hover:text-brand"
                title="Editar itens relacionados" aria-label="Editar itens relacionados">
                <Pencil size={13} />
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() => handleDelete(photo)}
                className="rounded-full bg-white/90 p-1 text-gray-500 shadow-sm hover:text-status-danger disabled:opacity-50"
                title="Remover" aria-label="Remover">
                <Trash2 size={14} />
              </button>
            </div>
          )}

          {!readOnly && editingId === photo.id ? (
            <EditItemsPanel
              photo={photo}
              budgetItems={budgetItems}
              disabled={isPending}
              onCancel={() => setEditingId(null)}
              onSave={(ids) => handleSaveItems(photo, ids)}
            />
          ) : (
            <div className="p-2">
              {CONTEXT_LABEL[photo.context] && (
                <span className="text-xs font-medium text-gray-500">{CONTEXT_LABEL[photo.context]}</span>
              )}
              {itemNames(photo.budget_item_ids).length > 0 && (
                <p className="truncate text-xs text-gray-600" title={itemNames(photo.budget_item_ids).join(', ')}>
                  {itemNames(photo.budget_item_ids).join(', ')}
                </p>
              )}
              {photo.caption && <p className="truncate text-xs text-gray-400">{photo.caption}</p>}
            </div>
          )}
        </div>
      ))}
    </div>
    </div>
  );
}

function EditItemsPanel({
  photo,
  budgetItems,
  disabled,
  onCancel,
  onSave,
}: {
  photo: ProjectPhotoWithUrl;
  budgetItems: BudgetItem[];
  disabled: boolean;
  onCancel: () => void;
  onSave: (ids: string[]) => void;
}) {
  const [selected, setSelected] = useState<string[]>(photo.budget_item_ids);

  function toggle(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]));
  }

  return (
    <div className="border-t border-gray-100 p-2">
      <div className="max-h-24 space-y-0.5 overflow-y-auto">
        {budgetItems.map((item) => (
          <label key={item.id} className="flex items-center gap-1.5 text-xs text-gray-700">
            <input type="checkbox" checked={selected.includes(item.id)} onChange={() => toggle(item.id)} />
            {item.item_name}
          </label>
        ))}
      </div>
      <div className="mt-1.5 flex gap-1.5">
        <button
          type="button"
          disabled={disabled}
          onClick={() => onSave(selected)}
          className="flex items-center gap-1 rounded-md bg-status-ok px-2 py-0.5 text-xs font-medium text-white disabled:opacity-50"
        >
          <Check size={11} />
          Salvar
        </button>
        <button type="button" onClick={onCancel} className="flex items-center gap-1 rounded-md border border-gray-300 px-2 py-0.5 text-xs text-gray-600">
          <X size={11} />
          Cancelar
        </button>
      </div>
    </div>
  );
}
