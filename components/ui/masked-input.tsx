'use client';

import { useState, type InputHTMLAttributes } from 'react';
import { MASKS, type MaskKind } from '@/lib/utils/masks';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value' | 'defaultValue' | 'type'> & {
  mask: MaskKind;
  defaultValue?: string | null;
  value?: string;
  onValueChange?: (v: string) => void;
};

// Campo de texto que aplica a máscara enquanto a pessoa digita (CNPJ, CPF, CEP, telefone).
export function MaskedInput({ mask, defaultValue, value, onValueChange, ...rest }: Props) {
  const fn = MASKS[mask];
  const [inner, setInner] = useState(fn(defaultValue ?? ''));
  const shown = value !== undefined ? value : inner;
  return (
    <input
      {...rest}
      type="text"
      inputMode={mask === 'phone' ? 'tel' : 'numeric'}
      value={shown}
      onChange={(e) => {
        const v = fn(e.target.value);
        if (value === undefined) setInner(v);
        onValueChange?.(v);
      }}
    />
  );
}
