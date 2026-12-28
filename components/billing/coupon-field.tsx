'use client';

import { createContext, useContext, useState, useTransition } from 'react';
import { checkCoupon } from '@/lib/actions/assinatura';

// O código digitado fica disponível para os botões "Assinar" da tabela.
const Ctx = createContext<{ code: string; setCode: (v: string) => void }>({ code: '', setCode: () => {} });

export const useCoupon = () => useContext(Ctx).code;

export function CouponProvider({ children }: { children: React.ReactNode }) {
  const [code, setCode] = useState('');
  return <Ctx.Provider value={{ code, setCode }}>{children}</Ctx.Provider>;
}

export function CouponField({ cycle }: { cycle: 'monthly' | 'yearly' }) {
  const { code, setCode } = useContext(Ctx);
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ text: string; error?: boolean; cycle: string } | null>(null);

  function check() {
    start(async () => {
      const r = await checkCoupon(code, cycle);
      setResult({ text: r.summary ? `Cupom válido: ${r.summary}. Agora escolha o plano.` : r.error ?? '', error: !r.summary, cycle });
    });
  }

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4">
      <label htmlFor="cupom" className="block text-sm font-medium text-gray-700">Tem um cupom de desconto?</label>
      <div className="mt-1.5 flex max-w-sm gap-2">
        <input id="cupom" value={code} maxLength={30} autoCapitalize="characters" autoComplete="off"
          onChange={(ev) => { setCode(ev.target.value.toUpperCase()); setResult(null); }}
          className="min-w-0 flex-1 rounded-md border border-gray-300 px-3 py-2 text-base uppercase sm:text-sm" />
        <button type="button" onClick={check} disabled={pending || !code.trim()}
          className="rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 disabled:opacity-50">
          {pending ? 'Conferindo...' : 'Conferir'}
        </button>
      </div>
      {result && result.cycle === cycle && (
        <p role="status" className={`mt-1.5 text-xs ${result.error ? 'text-status-danger' : 'text-green-700'}`}>{result.text}</p>
      )}
    </div>
  );
}
