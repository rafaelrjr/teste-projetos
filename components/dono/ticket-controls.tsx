'use client';

import { useActionState } from 'react';
import { updateTicketByOwner, type TicketState } from '@/lib/actions/chamados';
import { TICKET_STATUS } from '@/lib/chamados';

export function TicketControls({ id, status, note }: { id: string; status: string; note: string | null }) {
  const [state, action, pending] = useActionState<TicketState, FormData>(updateTicketByOwner, {});
  return (
    <form action={action} className="mt-3 space-y-2 border-t border-gray-100 pt-3">
      <input type="hidden" name="id" value={id} />
      <select name="status" defaultValue={status} aria-label="Andamento" className="rounded-md border border-gray-300 px-2 py-1 text-xs">
        {Object.entries(TICKET_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
      <textarea name="owner_note" defaultValue={note ?? ''} rows={3} aria-label="Resposta ao cliente" placeholder="Resposta que o cliente vai ver (opcional)" className="w-full rounded-md border border-gray-300 px-2 py-1 text-xs" />
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className="rounded-md bg-brand px-3 py-1 text-xs font-medium text-white disabled:opacity-50">Salvar</button>
        {state.error && <span className="text-xs text-status-danger">{state.error}</span>}
        {state.message && <span className="text-xs text-green-700">{state.message}</span>}
      </div>
    </form>
  );
}
