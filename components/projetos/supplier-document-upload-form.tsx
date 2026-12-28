'use client';

import { useState, useId } from 'react';
import { Upload, X, Loader2 } from 'lucide-react';
import { uploadSupplierDocument } from '@/lib/actions/documentos-fornecedor';
import type { BudgetItem } from '@/lib/types/projeto';

type Option = { value: string; label: string };

type PendingFile = {
  key: string;
  file: File;
  docType: string;
  supplierName: string;
  budgetItemId: string;
  expiresAt: string;
};

function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function SupplierDocumentUploadForm({
  projectId,
  budgetItems,
  typeOptions,
}: {
  projectId: string;
  budgetItems: BudgetItem[];
  typeOptions: Option[];
}) {
  const inputId = useId();
  const [defaultSupplierName, setDefaultSupplierName] = useState('');
  const [defaultSupplierDocument, setDefaultSupplierDocument] = useState('');
  const [pending, setPending] = useState<PendingFile[]>([]);
  const [sending, setSending] = useState(false);
  const [sendingIndex, setSendingIndex] = useState<number | null>(null);
  const [summary, setSummary] = useState<{ ok: number; fail: string[] } | null>(null);

  function handleFilesSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    const newEntries: PendingFile[] = files.map((file, i) => ({
      key: `${Date.now()}-${i}-${file.name}`,
      file,
      docType: typeOptions.some((o) => o.value === 'orcamento') ? 'orcamento' : typeOptions[0]?.value ?? '',
      supplierName: defaultSupplierName,
      budgetItemId: '',
      expiresAt: '',
    }));

    setPending((prev) => [...prev, ...newEntries]);
    setSummary(null);
    e.target.value = ''; // permite selecionar o mesmo arquivo de novo se remover e adicionar
  }

  function updateEntry(key: string, patch: Partial<PendingFile>) {
    setPending((prev) => prev.map((p) => (p.key === key ? { ...p, ...patch } : p)));
  }

  function removeEntry(key: string) {
    setPending((prev) => prev.filter((p) => p.key !== key));
  }

  async function handleSendAll() {
    if (pending.length === 0) return;

    const missingSupplier = pending.find((p) => !p.supplierName.trim());
    if (missingSupplier) {
      setSummary({ ok: 0, fail: [`"${missingSupplier.file.name}" está sem nome do fornecedor.`] });
      return;
    }

    setSending(true);
    setSummary(null);
    const failures: string[] = [];
    let successCount = 0;
    const stillPending: PendingFile[] = [];

    // Envia UM arquivo por vez, em requisições separadas — mesmo estando
    // reunidos numa única "leva" na tela, cada arquivo vai num envio à
    // parte. Se todos fossem mandados juntos numa única requisição, a
    // soma dos arquivos poderia estourar o limite de tamanho aceito pela
    // hospedagem (Vercel) e travar o envio inteiro do lote.
    for (let i = 0; i < pending.length; i++) {
      const entry = pending[i];
      setSendingIndex(i);

      try {
        let fileToSend = entry.file;
        if (fileToSend.type.startsWith('image/')) {
          const { resizeAndCompressImage } = await import('@/lib/utils/image-resize');
          fileToSend = await resizeAndCompressImage(fileToSend);
        }

        const formData = new FormData();
        formData.set('project_id', projectId);
        formData.set('doc_type', entry.docType);
        formData.set('supplier_name', entry.supplierName.trim());
        if (defaultSupplierDocument.trim()) formData.set('supplier_document', defaultSupplierDocument.trim());
        if (entry.docType === 'orcamento' && entry.budgetItemId) {
          formData.set('budget_item_id', entry.budgetItemId);
        }
        if (entry.docType !== 'orcamento' && entry.expiresAt) formData.set('expires_at', entry.expiresAt);
        formData.set('file', fileToSend);

        const result = await uploadSupplierDocument({}, formData);
        if (result.error) {
          failures.push(`"${entry.file.name}": ${result.error}`);
          stillPending.push(entry);
        } else {
          successCount++;
        }
      } catch {
        failures.push(`"${entry.file.name}": falha de conexão ao enviar. Tente novamente.`);
        stillPending.push(entry);
      }
    }

    setSendingIndex(null);
    setSending(false);
    setPending(stillPending); // mantém na tela só o que falhou, pra tentar de novo sem reselecionar tudo
    setSummary({ ok: successCount, fail: failures });
  }

  return (
    <div className="rounded-lg border border-dashed border-gray-300 bg-gray-50 p-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">
            Nome do fornecedor (padrão para os arquivos que você selecionar a seguir)
          </label>
          <input aria-label="Nome do fornecedor (padrão para os arquivos que você selecionar a seguir)"
            type="text"
            value={defaultSupplierName}
            onChange={(e) => setDefaultSupplierName(e.target.value)}
            placeholder="Ex: Refrigeração Silva Ltda"
            className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">CNPJ/CPF do fornecedor (opcional)</label>
          <input aria-label="CNPJ/CPF do fornecedor (opcional)"
            type="text"
            value={defaultSupplierDocument}
            onChange={(e) => setDefaultSupplierDocument(e.target.value)}
            placeholder="Ex: 00.000.000/0001-00"
            className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm"
          />
        </div>
      </div>

      <div className="mt-3">
        <label
          htmlFor={inputId}
          className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          <Upload size={15} />
          Selecionar arquivos (pode escolher vários de uma vez)
        </label>
        <input
          id={inputId}
          type="file"
          multiple
          accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
          onChange={handleFilesSelected}
          className="hidden"
        />
        <p className="mt-1 text-xs text-gray-400">
          PDF, imagem (JPG/PNG/WEBP) ou Word. Até 4MB por arquivo — fotos são redimensionadas automaticamente.
        </p>
      </div>

      {pending.length > 0 && (
        <div className="mt-4 space-y-2">
          <p className="text-xs font-medium text-gray-600">
            {pending.length} arquivo{pending.length > 1 ? 's' : ''} selecionado{pending.length > 1 ? 's' : ''} —
            indique do que se trata cada um:
          </p>

          {pending.map((entry, i) => (
            <div
              key={entry.key}
              className="grid grid-cols-1 items-center gap-2 rounded-md border border-gray-200 bg-white p-2.5 sm:grid-cols-[1.3fr_1fr_1fr_1fr_auto]"
            >
              <div className="overflow-hidden">
                <p className="truncate text-xs font-medium text-gray-700" title={entry.file.name}>
                  {entry.file.name}
                </p>
                <p className="text-[11px] text-gray-400">{formatSize(entry.file.size)}</p>
              </div>

              <select
                value={entry.docType}
                onChange={(e) => updateEntry(entry.key, { docType: e.target.value, budgetItemId: '' })}
                disabled={sending}
                className="rounded-md border border-gray-300 bg-white px-2 py-1.5 text-xs"
              >
                {typeOptions.map(({ value, label }) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>

              {entry.docType === 'orcamento' ? (
                <select
                  value={entry.budgetItemId}
                  onChange={(e) => updateEntry(entry.key, { budgetItemId: e.target.value })}
                  disabled={sending}
                  className="rounded-md border border-gray-300 bg-white px-2 py-1.5 text-xs"
                >
                  <option value="">Item (opcional)</option>
                  {budgetItems.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.item_name}
                    </option>
                  ))}
                </select>
              ) : (
                <label className="flex items-center gap-1.5 text-[11px] text-gray-500">
                  Validade
                  <input
                    type="date"
                    aria-label="Validade (opcional)"
                    value={entry.expiresAt}
                    onChange={(e) => updateEntry(entry.key, { expiresAt: e.target.value })}
                    disabled={sending}
                    className="w-full min-w-0 rounded-md border border-gray-300 bg-white px-2 py-1.5 text-xs"
                  />
                </label>
              )}

              <input
                type="text"
                value={entry.supplierName}
                onChange={(e) => updateEntry(entry.key, { supplierName: e.target.value })}
                placeholder="Nome do fornecedor"
                disabled={sending}
                className="rounded-md border border-gray-300 bg-white px-2 py-1.5 text-xs"
              />

              <div className="flex items-center justify-end">
                {sending && sendingIndex === i ? (
                  <Loader2 size={16} className="animate-spin text-gray-400" />
                ) : (
                  <button
                    type="button"
                    onClick={() => removeEntry(entry.key)}
                    disabled={sending}
                    className="text-gray-400 hover:text-status-danger disabled:opacity-50"
                    title="Remover da lista" aria-label="Remover da lista">
                    <X size={16} />
                  </button>
                )}
              </div>
            </div>
          ))}

          <button
            type="button"
            onClick={handleSendAll}
            disabled={sending}
            className="mt-2 w-full rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-50 sm:w-auto"
          >
            {sending
              ? `Enviando ${(sendingIndex ?? 0) + 1} de ${pending.length}...`
              : `Enviar ${pending.length} documento${pending.length > 1 ? 's' : ''}`}
          </button>
        </div>
      )}

      {summary && (
        <div className="mt-3 space-y-1">
          {summary.ok > 0 && (
            <p className="text-xs text-status-ok">
              {summary.ok} documento{summary.ok > 1 ? 's' : ''} enviado{summary.ok > 1 ? 's' : ''} com sucesso.
            </p>
          )}
          {summary.fail.map((msg, i) => (
            <p key={i} className="text-xs text-status-danger">
              {msg}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
