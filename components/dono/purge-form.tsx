'use client';

import { useActionState } from 'react';
import { deleteInactiveOrganization } from '@/lib/actions/retencao';

export function PurgeForm({ id, slug }: { id: string; slug: string }) {
  const [state, action, pending] = useActionState(deleteInactiveOrganization, {});
  return (
    <form action={action} className="mt-2 flex flex-wrap items-end gap-2">
      <input type="hidden" name="organization_id" value={id} />
      <label className="text-xs text-gray-600">
        Para confirmar, digite <b>{slug}</b>
        <input name="confirm" autoCapitalize="none" autoComplete="off" className="mt-1 block w-56 rounded-md border border-gray-300 px-2 py-1.5 text-sm" />
      </label>
      <button disabled={pending} className="min-h-[40px] rounded-md bg-red-700 px-4 text-sm font-semibold text-white disabled:opacity-50">
        {pending ? 'Excluindo...' : 'Excluir dados de vez'}
      </button>
      {state.error && <p className="w-full text-xs text-status-danger">{state.error}</p>}
      {state.message && <p className="w-full text-xs text-status-ok">{state.message}</p>}
    </form>
  );
}
