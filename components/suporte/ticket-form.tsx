'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createTicket, uploadTicketFile, notifyTicketCreated } from '@/lib/actions/chamados';
import { TICKET_KINDS, MAX_TICKET_FILES, MAX_TICKET_FILE_MB } from '@/lib/chamados';

export function TicketForm({ defaultKind = 'melhoria' }: { defaultKind?: string }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [kind, setKind] = useState(defaultKind);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const fd = new FormData(form);
    const files = (fd.getAll('files') as File[]).filter((f) => f.size > 0);
    setError(null);
    setDone(null);
    if (files.length > MAX_TICKET_FILES) return setError(`Anexe no máximo ${MAX_TICKET_FILES} arquivos por pedido.`);
    const big = files.find((f) => f.size > MAX_TICKET_FILE_MB * 1024 * 1024);
    if (big) return setError(`"${big.name}" passa de ${MAX_TICKET_FILE_MB} MB. Reduza o arquivo ou coloque um link para ele na descrição.`);

    setBusy(true);
    const created = await createTicket({ kind, title: String(fd.get('title') ?? ''), description: String(fd.get('description') ?? '') });
    if (created.error || !created.id) {
      setBusy(false);
      return setError(created.error ?? 'Não foi possível enviar.');
    }
    const failed: string[] = [];
    for (const f of files) {
      const one = new FormData();
      one.set('ticket_id', created.id);
      one.set('file', f);
      try {
        const r = await uploadTicketFile(one);
        if (r.error) failed.push(r.error);
      } catch {
        failed.push(`${f.name}: falha de conexão.`);
      }
    }
    await notifyTicketCreated(created.id).catch(() => {});
    setBusy(false);
    form.reset();
    setKind(defaultKind);
    setDone(failed.length ? `Pedido enviado, mas alguns arquivos não subiram: ${failed.join(' ')}` : 'Pedido enviado! Avisaremos aqui quando houver andamento.');
    router.refresh();
  }

  const field = 'w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-brand focus:outline-none';
  return (
    <form ref={formRef} onSubmit={onSubmit} className="space-y-3 rounded-2xl border border-gray-200 bg-white p-5">
      <div>
        <label htmlFor="t-kind" className="mb-1 block text-sm font-medium text-gray-700">O que você quer pedir?</label>
        <select id="t-kind" value={kind} onChange={(e) => setKind(e.target.value)} className={field}>
          {Object.entries(TICKET_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        {kind === 'modelo' && (
          <p className="mt-1 text-xs text-gray-500">
            Anexe o modelo de prestação de contas e a lista de arquivos exigidos pelo seu financiador (PDF, Word, Excel ou fotos). Com isso, analisamos e incluímos no sistema.
          </p>
        )}
      </div>
      <div>
        <label htmlFor="t-title" className="mb-1 block text-sm font-medium text-gray-700">Título</label>
        <input id="t-title" name="title" required maxLength={140} className={field} placeholder="Ex.: Relatório com a logo do financiador" />
      </div>
      <div>
        <label htmlFor="t-desc" className="mb-1 block text-sm font-medium text-gray-700">Descrição</label>
        <textarea id="t-desc" name="description" required rows={5} maxLength={5000} className={field} placeholder="Conte o que precisa e por quê. Se for um problema, diga o que você fez e o que apareceu na tela." />
      </div>
      <div>
        <label htmlFor="t-files" className="mb-1 block text-sm font-medium text-gray-700">Anexos (opcional)</label>
        <input id="t-files" name="files" type="file" multiple className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm file:mr-2 file:rounded file:border-0 file:bg-gray-100 file:px-2 file:py-1 file:text-xs" />
        <p className="mt-1 text-xs text-gray-400">Até {MAX_TICKET_FILES} arquivos de {MAX_TICKET_FILE_MB} MB cada: prints, fotos, PDF, Word ou Excel.</p>
      </div>
      {error && <p role="alert" className="text-sm text-status-danger">{error}</p>}
      {done && <p role="status" className="text-sm text-green-700">{done}</p>}
      <button type="submit" disabled={busy} className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-50">
        {busy ? 'Enviando...' : 'Enviar pedido'}
      </button>
    </form>
  );
}
