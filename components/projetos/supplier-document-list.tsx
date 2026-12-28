'use client';

import { useState, useEffect, useTransition } from 'react';
import { FileText, Download, Trash2 } from 'lucide-react';
import { getSupplierDocumentDownloadUrl, deleteSupplierDocument, setSupplierDocumentExpiry } from '@/lib/actions/documentos-fornecedor';
import type { SupplierDocument, BudgetItem } from '@/lib/types/projeto';
import { CERT_WARNING_DAYS, expiryText, todayInBrazil } from '@/lib/alerts/certificates';
import { daysBetween } from '@/lib/alerts/rules';

export function SupplierDocumentList({
  documents,
  budgetItems,
  projectId,
  typeLabels,
  readOnly = false,
}: {
  documents: SupplierDocument[];
  budgetItems: BudgetItem[];
  projectId: string;
  typeLabels: Record<string, string>;
  readOnly?: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [items, setItems] = useState(documents);
  useEffect(() => setItems(documents), [documents]);

  const itemNameById = new Map(budgetItems.map((i) => [i.id, i.item_name]));

  async function handleDownload(doc: SupplierDocument) {
    setDownloadingId(doc.id);
    const url = await getSupplierDocumentDownloadUrl(doc.file_path);
    setDownloadingId(null);
    if (url) {
      window.open(url, '_blank');
    } else {
      alert('Não foi possível gerar o link de download. Tente novamente.');
    }
  }

  function saveExpiry(doc: SupplierDocument, value: string) {
    if (value === (doc.expires_at ?? '')) return;
    startTransition(async () => {
      const result = await setSupplierDocumentExpiry(doc.id, value, projectId);
      if (result.error) alert(result.error);
      else setItems((prev) => prev.map((d) => (d.id === doc.id ? { ...d, expires_at: value || null } : d)));
    });
  }

  function handleDelete(doc: SupplierDocument) {
    if (!confirm(`Remover o documento "${doc.file_name}"? Essa ação não pode ser desfeita.`)) {
      return;
    }
    startTransition(async () => {
      const result = await deleteSupplierDocument(doc.id, doc.file_path, projectId);
      if (result.error) {
        alert(result.error);
      } else {
        setItems((prev) => prev.filter((d) => d.id !== doc.id));
      }
    });
  }

  if (items.length === 0) {
    return <p className="text-sm text-gray-400">Nenhum documento de fornecedor anexado ainda.</p>;
  }

  // Agrupado por fornecedor, pra facilitar conferir se falta algum
  // documento de regularidade de uma empresa específica.
  const bySupplier = new Map<string, SupplierDocument[]>();
  for (const doc of items) {
    const list = bySupplier.get(doc.supplier_name) ?? [];
    list.push(doc);
    bySupplier.set(doc.supplier_name, list);
  }

  return (
    <div className="space-y-4">
      {Array.from(bySupplier.entries()).map(([supplierName, docs]) => (
        <div key={supplierName}>
          <p className="mb-1.5 text-xs font-semibold uppercase text-gray-400">{supplierName}</p>
          <div className="space-y-2">
            {docs.map((doc) => (
              <div
                key={doc.id}
                className="flex items-center justify-between rounded-2xl border border-gray-200 bg-white p-3 text-sm"
              >
                <div className="flex items-center gap-2 overflow-hidden">
                  <FileText size={16} className="shrink-0 text-gray-400" />
                  <div className="overflow-hidden">
                    <p className="truncate text-gray-700">{doc.file_name}</p>
                    <p className="truncate text-xs text-gray-400">
                      {doc.budget_item_id && itemNameById.get(doc.budget_item_id)
                        ? `Referente a: ${itemNameById.get(doc.budget_item_id)}`
                        : doc.notes || null}
                    </p>
                    {doc.doc_type !== 'orcamento' && (!readOnly || doc.expires_at) && (
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-gray-500">
                        <span>Validade:</span>
                        {readOnly ? (
                          <span>{doc.expires_at?.split('-').reverse().join('/')}</span>
                        ) : (
                          <input
                            type="date"
                            aria-label={`Validade de ${doc.file_name}`}
                            defaultValue={doc.expires_at ?? ''}
                            // Salva ao sair do campo, para não gravar a cada número digitado.
                            onBlur={(e) => saveExpiry(doc, e.target.value)}
                            className="rounded-md border border-gray-200 bg-white px-1.5 py-1 text-xs"
                          />
                        )}
                        {doc.expires_at && daysBetween(todayInBrazil(), doc.expires_at) <= CERT_WARNING_DAYS && (
                          <span className="font-semibold text-status-danger">{expiryText(todayInBrazil(), doc.expires_at)}</span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-3">
                  <span className="whitespace-nowrap text-xs uppercase text-gray-400">
                    {typeLabels[doc.doc_type] ?? doc.doc_type}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDownload(doc)}
                    disabled={downloadingId === doc.id}
                    className="text-gray-500 hover:text-gray-900 disabled:opacity-50"
                    title="Baixar" aria-label="Baixar">
                    <Download size={16} />
                  </button>
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() => handleDelete(doc)}
                      disabled={isPending}
                      className="text-gray-400 hover:text-status-danger disabled:opacity-50"
                      title="Remover" aria-label="Remover">
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
