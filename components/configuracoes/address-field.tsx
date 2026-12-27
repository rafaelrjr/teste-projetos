'use client';

import { useState } from 'react';

const compose = (p: { street: string; tail: string }, n: string) =>
  [p.street && `${p.street}${n.trim() ? `, ${n.trim()}` : ''}`, p.tail].filter(Boolean).join(' - ');

const inputCls = 'w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm';

// Endereço com ajuda do CEP (consulta pública do ViaCEP). A pessoa só completa o número.
export function AddressField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [cep, setCep] = useState('');
  const [num, setNum] = useState('');
  // Partes achadas pelo CEP, para encaixar o número no meio do endereço.
  const [found, setFound] = useState<{ street: string; tail: string } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function lookup(raw: string) {
    const digits = raw.replace(/\D/g, '').slice(0, 8);
    setCep(digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits);
    setMsg(null);
    setFound(null);
    if (digits.length !== 8) return;
    setMsg('Buscando...');
    try {
      const r = await (await fetch(`https://viacep.com.br/ws/${digits}/json/`)).json();
      if (r.erro) return setMsg('CEP não encontrado. Escreva o endereço abaixo.');
      const tail = [r.bairro, `${r.localidade}/${r.uf}`].filter(Boolean).join(' - ') + ` - CEP ${digits.slice(0, 5)}-${digits.slice(5)}`;
      const parts = { street: r.logradouro ?? '', tail };
      setFound(parts);
      onChange(compose(parts, num));
      setMsg('Endereço preenchido. Agora informe o número.');
    } catch {
      setMsg('Não foi possível buscar agora. Escreva o endereço abaixo.');
    }
  }

  function changeNumber(n: string) {
    setNum(n);
    if (found) onChange(compose(found, n));
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <input aria-label="CEP (opcional)" placeholder="CEP (opcional)" inputMode="numeric" value={cep} onChange={(e) => lookup(e.target.value)} className={`${inputCls} min-w-0 flex-1 sm:max-w-44`} />
        {found && (
          <input aria-label="Número" placeholder="Número" value={num} onChange={(e) => changeNumber(e.target.value)} className={`${inputCls} max-w-28`} />
        )}
      </div>
      {msg && <p className="text-xs text-gray-500">{msg}</p>}
      <input aria-label="Endereço" name="address" placeholder="Rua, número, bairro, cidade/UF" value={value} onChange={(e) => onChange(e.target.value)} className={inputCls} />
    </div>
  );
}
