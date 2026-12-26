'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CloudOff, RefreshCw, Trash2 } from 'lucide-react';
import { uploadProjectPhoto } from '@/lib/actions/fotos';
import { createInvoice, markInvoiceAsPaid } from '@/lib/actions/notas-fiscais';
import { uploadBankStatement } from '@/lib/actions/bancario';
import { updateGoalProgress } from '@/lib/actions/plano';
import { listQueue, removeQueued, updateQueued, toFormData, QUEUE_EVENT, type QueuedItem } from '@/lib/offline/queue';

const KIND_LABEL = { foto: 'Foto', nota: 'Nota fiscal', comprovante: 'Comprovante', extrato: 'Extrato', meta: 'Andamento da meta' } as const;

async function send(item: QueuedItem) {
  const fd = toFormData(item);
  switch (item.kind) {
    case 'foto': return uploadProjectPhoto({}, fd);
    case 'nota': return createInvoice({}, fd);
    case 'comprovante': return markInvoiceAsPaid({}, fd);
    case 'extrato': return uploadBankStatement({}, fd);
    case 'meta':
      return updateGoalProgress({
        goalId: String(fd.get('goalId')),
        projectId: String(fd.get('projectId')),
        quantityAchieved: Number(fd.get('quantityAchieved')),
        status: String(fd.get('status')),
        resultNotes: String(fd.get('resultNotes') ?? ''),
      });
  }
}

// Aviso de conexão e envio automático dos lançamentos feitos sem sinal.
export function OfflineSync() {
  const router = useRouter();
  const [online, setOnline] = useState(true);
  const [items, setItems] = useState<QueuedItem[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const busy = useRef(false);

  const reload = useCallback(async () => {
    try {
      setItems(await listQueue());
    } catch {
      setItems([]);
    }
  }, []);

  const sync = useCallback(async () => {
    if (busy.current || !navigator.onLine) return;
    busy.current = true;
    setSyncing(true);
    let sent = 0;
    try {
      const pending = (await listQueue()).filter((i) => !i.error);
      for (const item of pending) {
        try {
          const result = (await send(item)) as { error?: string; errors?: Record<string, string[]> };
          const err = result.error ?? (result as { errors?: Record<string, string[]> }).errors;
          if (err) {
            const msg = typeof err === 'string' ? err : 'Confira os dados informados (campos obrigatórios).';
            await updateQueued({ ...item, error: msg });
          } else {
            await removeQueued(item.id);
            sent++;
          }
        } catch {
          break; // a conexão caiu de novo: o que sobrou fica na fila
        }
      }
    } finally {
      busy.current = false;
      setSyncing(false);
      await reload();
    }
    if (sent > 0) {
      setDone(`${sent} lançamento${sent > 1 ? 's' : ''} enviado${sent > 1 ? 's' : ''}.`);
      router.refresh();
      window.setTimeout(() => setDone(null), 6000);
    }
  }, [reload, router]);

  useEffect(() => {
    setOnline(navigator.onLine);
    reload().then(() => sync());
    const goOnline = () => {
      setOnline(true);
      sync();
    };
    const goOffline = () => setOnline(false);
    const onVisible = () => {
      if (document.visibilityState === 'visible') sync();
    };
    const onQueue = () => {
      reload();
      sync();
    };
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    window.addEventListener(QUEUE_EVENT, onQueue);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
      window.removeEventListener(QUEUE_EVENT, onQueue);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [reload, sync]);

  const waiting = items.filter((i) => !i.error);
  const failed = items.filter((i) => i.error);
  if (online && items.length === 0 && !done) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-3 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-30 space-y-2 rounded-2xl bg-sidebar p-3.5 text-sm text-white shadow-xl md:inset-x-auto md:bottom-4 md:right-4 md:w-96"
    >
      {!online && (
        <p className="flex items-start gap-2">
          <CloudOff size={18} className="mt-0.5 shrink-0" />
          <span>
            <b>Sem conexão.</b> O que você lançar (fotos, notas, comprovantes, extratos e metas) fica salvo neste aparelho e é enviado quando o sinal voltar. Mantenha esta página aberta.
          </span>
        </p>
      )}
      {waiting.length > 0 && (
        <div className="flex items-center justify-between gap-3">
          <span>
            {waiting.length} lançamento{waiting.length > 1 ? 's' : ''} aguardando envio
          </span>
          {online && (
            <button type="button" onClick={sync} disabled={syncing} className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white px-3 font-semibold text-[#1F2A44] disabled:opacity-60">
              <RefreshCw size={16} className={syncing ? 'animate-spin' : ''} />
              {syncing ? 'Enviando…' : 'Enviar agora'}
            </button>
          )}
        </div>
      )}
      {failed.map((i) => (
        <div key={i.id} className="rounded-xl bg-white/10 p-2.5">
          <p className="font-semibold">
            {KIND_LABEL[i.kind]} não enviada: {i.label}
          </p>
          <p className="mt-0.5 text-[13px] text-[#E4E9F2]">{i.error}</p>
          <button type="button" onClick={() => removeQueued(i.id)} className="mt-1.5 flex min-h-[44px] items-center gap-1.5 text-[13px] font-semibold underline">
            <Trash2 size={15} /> Descartar
          </button>
        </div>
      ))}
      {done && <p className="font-semibold text-[#9FE6BE]">{done}</p>}
    </div>
  );
}
