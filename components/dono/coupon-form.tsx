'use client';

import { useActionState } from 'react';
import { createCouponByOwner } from '@/lib/actions/cupons';

const input = 'mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-base sm:text-sm';

export function CouponForm() {
  const [state, action, pending] = useActionState(createCouponByOwner, {});
  return (
    <form action={action} className="grid gap-3 rounded-2xl border border-gray-200 bg-white p-4 text-sm text-gray-700 sm:grid-cols-2">
      <label>Código<input name="code" required maxLength={30} placeholder="BEMVINDO20" autoCapitalize="characters" className={`${input} uppercase`} /></label>
      <label>Desconto (%)<input name="percent" type="number" required min={1} max={90} className={input} /></label>
      <label>Meses com desconto<input name="months" type="number" min={1} max={24} defaultValue={3} className={input} /></label>
      <label>Limite de usos (vazio = sem limite)<input name="max_uses" type="number" min={1} className={input} /></label>
      <label>Pode ser usado até (vazio = sem data)<input name="valid_until" type="date" className={input} /></label>
      <label>Anotação só para você<input name="note" maxLength={200} className={input} /></label>
      <div className="sm:col-span-2">
        <button disabled={pending} className="rounded-md bg-brand px-4 py-2 font-medium text-white disabled:opacity-50">{pending ? 'Criando...' : 'Criar cupom'}</button>
        {state.error && <span className="ml-3 text-status-danger">{state.error}</span>}
        {state.message && <span className="ml-3 text-green-700">{state.message}</span>}
      </div>
    </form>
  );
}
