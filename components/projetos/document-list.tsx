'use client';

import { useState, useEffect, useTransition } from 'react';
import { FileText, Download, Trash2 } from 'lucide-react';
import { getDocumentDownloadUrl, deleteProjectDocument } from '@/lib/actions/documentos';
import type { ProjectDocument } from '@/lib/types/projeto';


export function DocumentList({
  documents,
  projectId,
  typeLabels,
  readOnly = false,
}: {
  documents: ProjectDocument[];
  projectId: string;
  typeLabels: Record<string, string>;
  readOnly?: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [items, setItems] = useState(documents);
  useEffect(() => setItems(documents), [documents]);

  async function handleDownload(doc: ProjectDocument) {
    setDownloadingId(doc.id);
    const url = await getDocumentDownloadUrl(doc.file_path);
    setDownloadingId(null);
    if (url) {
      window.open(url, '_blank');
    } else {
      alert('Não foi possível gerar o link de download. Tente novamente.');
    }
  }

  function handleDelete(doc: ProjectDocument) {
    if (!confirm(`Remover o documento "${doc.file_name}"? Essa ação não pode ser desfeita.`)) {
      return;
    }
    startTransition(async () => {
      const result = await deleteProjectDocument(doc.id, doc.file_path, projectId);
      if (result.error) {
        alert(result.error);
      } else {
        setItems((prev) => prev.filter((d) => d.id !== doc.id));
      }
    });
  }

  if (items.length === 0) {
    return <p className="text-sm text-gray-400">Nenhum documento anexado ainda.</p>;
  }

  return (
    <div className="space-y-2">
      {items.map((doc) => (
        <div
          key={doc.id}
          className="flex items-center justify-between rounded-2xl border border-gray-200 bg-white p-3 text-sm"
        >
          <div className="flex items-center gap-2 overflow-hidden">
            <FileText size={16} className="shrink-0 text-gray-400" />
            <div className="overflow-hidden">
              <p className="truncate text-gray-700">{doc.file_name}</p>
              {doc.notes && <p className="truncate text-xs text-gray-400">{doc.notes}</p>}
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
  );
}
