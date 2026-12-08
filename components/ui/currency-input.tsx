'use client';

// Máscara de moeda no padrão brasileiro: o usuário digita só números (ex:
// "123456") e o campo formata sozinho como "1.234,56" — os dois últimos
// dígitos sempre viram os centavos, igual a maioria dos apps bancários.
//
// Funciona tanto dentro de formulários nativos (passe `name` e ele cria um
// campo escondido com o valor "cru", em formato decimal com ponto, pronto
// pra ser lido via FormData) quanto em componentes que controlam o valor
// via estado do React (omita `name` e só use `value`/`onChange`).

function centsToRaw(cents: number): string {
  return (cents / 100).toFixed(2);
}

function centsToDisplay(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function rawToCents(raw: string): number {
  const n = Number(raw);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

export function CurrencyInput({
  name,
  value,
  onChange,
  required,
  className,
  placeholder = '0,00',
}: {
  name?: string;
  value: string; // valor "cru" em decimal, ex: "1234.56" (ou "" se vazio)
  onChange: (raw: string) => void;
  required?: boolean;
  className?: string;
  placeholder?: string;
}) {
  const cents = rawToCents(value);
  const display = value === '' ? '' : centsToDisplay(cents);

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const digits = e.target.value.replace(/\D/g, '');
    const newCents = digits === '' ? 0 : parseInt(digits, 10);
    onChange(digits === '' ? '' : centsToRaw(newCents));
  }

  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-gray-400">
        R$
      </span>
      <input
        type="text"
        inputMode="decimal"
        value={display}
        onChange={handleChange}
        required={required}
        placeholder={placeholder}
        className={`pl-8 ${className ?? ''}`}
      />
      {name && <input type="hidden" name={name} value={value === '' ? '0' : value} />}
    </div>
  );
}
