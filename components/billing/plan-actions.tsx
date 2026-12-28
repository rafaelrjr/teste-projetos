'use client';

import { useState, useTransition } from 'react';
import { cancelSubscriptionAction, startCheckout } from '@/lib/actions/assinatura';
import { useCoupon } from '@/components/billing/coupon-field';

// Botão "Assinar / Trocar para este plano" de cada coluna da comparação.
export function PlanButton({ planKey, label, cycle }: { planKey: string; label: string; cycle: 'monthly' | 'yearly' }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);

  const coupon = useCoupon();

  function go() {
    setMsg(null);
    start(async () => {
      const r = await startCheckout(planKey, cycle, coupon);
      if (r.url) window.location.href = r.url;
      else if (r.error) setMsg({ text: r.error, error: true });
      else if (r.message) setMsg({ text: r.message });
    });
  }

  return (
    <div className="mt-1.5">
      <button type="button" onClick={go} disabled={pending}
        className="rounded-md bg-brand px-2.5 py-1 text-xs font-medium text-white hover:bg-brand-dark disabled:opacity-50">
        {pending ? 'Aguarde...' : label}
      </button>
      {msg && <p className={`mt-1 max-w-[11rem] text-xs font-normal ${msg.error ? 'text-status-danger' : 'text-green-700'}`}>{msg.text}</p>}
    </div>
  );
}

export function CancelButton() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  function go() {
    if (!window.confirm('Cancelar a assinatura? O acesso completo continua até o fim do período já pago e depois seus dados são guardados por 90 dias antes de serem excluídos.')) return;
    start(async () => {
      const r = await cancelSubscriptionAction();
      setMsg(r.error ?? r.message ?? null);
    });
  }
  return (
    <span>
      <button type="button" onClick={go} disabled={pending} className="text-xs text-gray-500 underline disabled:opacity-50">
        {pending ? 'Cancelando...' : 'Cancelar assinatura'}
      </button>
      {msg && <span className="ml-2 text-xs text-gray-600">{msg}</span>}
    </span>
  );
}
