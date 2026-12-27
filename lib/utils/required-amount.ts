import { z } from 'zod';

// Valor obrigatório: campo vazio é erro, nunca vira zero (zero precisa ser digitado).
export const requiredAmount = (max = 9_999_999_999) =>
  z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.coerce.number({ message: 'Informe o valor (se for zero, digite 0).' }).min(0).max(max)
  );
