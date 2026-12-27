'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, X } from 'lucide-react';
import { uploadProjectPhoto } from '@/lib/actions/fotos';
import { enqueueOffline } from '@/lib/offline/queue';
import type { BudgetItem } from '@/lib/types/projeto';

const CONTEXT_OPTIONS = [
  { value: 'sem_contexto', label: 'Sem contexto específico' },
  { value: 'antes', label: 'Antes' },
  { value: 'durante', label: 'Durante' },
  { value: 'depois', label: 'Depois' },
];

export function PhotoUploadForm({
  projectId,
  budgetItems,
}: {
  projectId: string;
  budgetItems: BudgetItem[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);

  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const pending = progress !== null;
  // Fotos sem data nos metadados: pergunta a data antes de enviar (em branco = hoje).
  const [askDate, setAskDate] = useState<{ files: File[]; names: string[]; base: FormData } | null>(null);
  const [manualDate, setManualDate] = useState('');

  // Envia as fotos uma a uma: cada uma é redimensionada, recebe a data
  // estampada (se tiver a data da câmera nos metadados) e só então sobe.
  // Mandar uma por vez também evita estourar o limite de tamanho da Vercel.
  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const base = new FormData(form);
    const files = (base.getAll('file') as File[]).filter((f) => f.size > 0);
    if (files.length === 0) {
      setError('Selecione ao menos uma foto.');
      return;
    }

    setError(null);
    const { readCaptureDate } = await import('@/lib/utils/stamp-photo');
    const missing: string[] = [];
    for (const f of files) if (!(await readCaptureDate(f).catch(() => null))) missing.push(f.name);
    if (missing.length > 0) {
      setManualDate('');
      setAskDate({ files, names: missing, base });
      return;
    }
    await upload(form, base, files, undefined);
  }

  async function confirmDate() {
    if (!askDate || !formRef.current) return;
    const { dateFromInput } = await import('@/lib/utils/stamp-photo');
    const chosen = dateFromInput(manualDate) ?? new Date();
    const { files, base } = askDate;
    setAskDate(null);
    await upload(formRef.current, base, files, chosen);
  }

  async function upload(form: HTMLFormElement, base: FormData, files: File[], fallbackDate: Date | undefined) {
    setProgress({ done: 0, total: files.length });
    const failed: string[] = [];
    let sent = 0;
    let queued = 0;

    for (const original of files) {
      const formData = new FormData();
      formData.set('project_id', projectId);
      formData.set('context', String(base.get('context') ?? 'sem_contexto'));
      formData.set('caption', String(base.get('caption') ?? ''));
      formData.set('budget_item_ids_json', JSON.stringify(selectedItemIds));

      let file = original;
      // Import dinâmico + try/catch: se o redimensionamento/estampa falhar
      // (formato não suportado pelo navegador etc.), a foto original sobe do mesmo jeito.
      try {
        const { prepareProjectPhoto } = await import('@/lib/utils/stamp-photo');
        const prepared = await prepareProjectPhoto(original, fallbackDate);
        file = prepared.file;
        if (prepared.takenAt) formData.set('taken_at', prepared.takenAt);
        formData.set('stamped', prepared.stamped ? '1' : '0');
      } catch {
        // segue com o arquivo original
      }
      formData.set('file', file);

      // Sem sinal: a foto (já redimensionada e com a data estampada) fica guardada no aparelho
      // e sobe sozinha quando a conexão voltar.
      if (!navigator.onLine) {
        await enqueueOffline('foto', projectId, original.name, formData);
        queued++;
        setProgress({ done: sent + queued + failed.length, total: files.length });
        continue;
      }

      try {
        const result = await uploadProjectPhoto({}, formData);
        if (result.error) failed.push(`${original.name} (${result.error})`);
        else sent++;
      } catch {
        if (!navigator.onLine) {
          await enqueueOffline('foto', projectId, original.name, formData);
          queued++;
        } else {
          failed.push(`${original.name} (falha de conexão ou arquivo grande demais)`);
        }
      }
      setProgress({ done: sent + queued + failed.length, total: files.length });
    }

    setProgress(null);
    if (failed.length === 0) {
      form.reset();
      setSelectedItemIds([]);
      setOpen(false);
      router.refresh();
    } else {
      setError(
        `${sent + queued} de ${files.length} foto(s) enviada(s)${queued ? ` (${queued} guardada(s) para enviar quando houver sinal)` : ''}. Não foram enviadas: ${failed.join('; ')}. Selecione novamente apenas essas e tente de novo.`
      );
      router.refresh();
    }
  }

  function toggleItem(id: string) {
    setSelectedItemIds((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]));
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-1.5 rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
      >
        <Plus size={14} />
        Anexar fotos
      </button>
    );
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="rounded-lg border border-gray-200 bg-gray-50 p-4">
      <input type="hidden" name="project_id" value={projectId} />

      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-medium text-gray-800">Anexar fotos</h3>
        <button type="button" onClick={() => setOpen(false)} className="text-gray-400 hover:text-gray-700">
          <X size={16} />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-medium text-gray-600">Fotos (pode selecionar várias de uma vez)</label>
          <input aria-label="Fotos (pode selecionar várias de uma vez)"
            type="file"
            name="file"
            multiple
            required
            accept=".jpg,.jpeg,.png,.webp"
            className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm file:mr-2 file:rounded file:border-0 file:bg-gray-100 file:px-2 file:py-1 file:text-xs"
          />
          <p className="mt-1 text-xs text-gray-400">
            A data em que a foto foi tirada (metadado da câmera/celular) é estampada automaticamente no
            canto da imagem. Se alguma foto não tiver essa informação, o sistema pergunta a data antes de enviar.
          </p>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Momento</label>
          <select aria-label="Momento"
            name="context"
            className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm"
          >
            {CONTEXT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Legenda (opcional — vale para todas as fotos)</label>
          <input aria-label="Legenda (opcional — vale para todas as fotos)"
            name="caption"
            className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-medium text-gray-600">
            Itens relacionados (opcional — marque quantos aparecerem na foto)
          </label>
          <div className="max-h-36 space-y-1 overflow-y-auto rounded-md border border-gray-300 bg-white p-2">
            {budgetItems.map((item) => (
              <label key={item.id} className="flex items-center gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={selectedItemIds.includes(item.id)}
                  onChange={() => toggleItem(item.id)}
                />
                {item.item_name}
              </label>
            ))}
            {budgetItems.length === 0 && (
              <p className="text-xs text-gray-400">Nenhum item de orçamento cadastrado ainda.</p>
            )}
          </div>
          {selectedItemIds.length > 1 && (
            <p className="mt-1 text-xs text-gray-400">
              Cada foto será vinculada aos {selectedItemIds.length} itens marcados. Momento, legenda e itens valem para todas as fotos deste envio.
            </p>
          )}
        </div>
      </div>

      {askDate && (
        <div className="mt-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-medium">
            {askDate.names.length === 1 ? '1 foto não tem a data nos metadados' : `${askDate.names.length} fotos não têm a data nos metadados`}
          </p>
          <p className="mt-0.5 text-xs">
            {askDate.names.slice(0, 4).join(', ')}
            {askDate.names.length > 4 ? ` e mais ${askDate.names.length - 4}` : ''}. Informe a data para estampar nelas; se deixar em branco, será usada a data de hoje.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input
              type="date"
              aria-label="Data das fotos sem metadados"
              value={manualDate}
              max={new Date().toISOString().slice(0, 10)}
              onChange={(e) => setManualDate(e.target.value)}
              className="rounded-md border border-gray-300 bg-white px-2 py-1 text-sm"
            />
            <button type="button" onClick={confirmDate} className="rounded-md bg-brand px-3 py-1 text-sm font-medium text-white hover:bg-brand-dark">
              {manualDate ? 'Enviar com esta data' : 'Enviar com a data de hoje'}
            </button>
            <button type="button" onClick={() => setAskDate(null)} className="text-xs text-gray-600 underline">Cancelar</button>
          </div>
        </div>
      )}

      {error && <p className="mt-2 text-xs text-status-danger">{error}</p>}

      <button
        type="submit"
        disabled={pending || askDate !== null}
        className="mt-3 rounded-md bg-brand px-4 py-1.5 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-50"
      >
        {progress ? `Enviando ${Math.min(progress.done + 1, progress.total)} de ${progress.total}...` : 'Salvar fotos'}
      </button>
    </form>
  );
}
