// Regras do cupom de desconto (funções puras, sem banco).
import type { Cycle } from './cycle';

export type Coupon = {
  id: string;
  code: string;
  percent: number;
  months: number;
  valid_until: string | null; // AAAA-MM-DD (vale até o fim desse dia)
  max_uses: number | null;
  active: boolean;
};

export const normalizeCode = (v: unknown) => String(v ?? '').trim().toUpperCase().replace(/\s+/g, '');

export const discountedCents = (fullCents: number, percent: number) => Math.round((fullCents * (100 - percent)) / 100);

// No anual o desconto vale uma vez só (o primeiro ano).
export const discountCharges = (months: number, cycle: Cycle) => (cycle === 'yearly' ? 1 : months);

export function couponProblem(c: Coupon | null, ctx: { today: string; uses: number; alreadyPaid: boolean }): string | null {
  if (!c || !c.active) return 'Cupom não encontrado.';
  if (c.valid_until && ctx.today > c.valid_until) return 'Este cupom já venceu.';
  if (ctx.alreadyPaid) return 'Sua instituição já usou este cupom.';
  if (c.max_uses != null && ctx.uses >= c.max_uses) return 'Este cupom já atingiu o limite de usos.';
  return null;
}

export function couponSummary(percent: number, months: number, cycle: Cycle): string {
  if (cycle === 'yearly') return `${percent}% de desconto no primeiro ano`;
  return months === 1 ? `${percent}% de desconto na primeira mensalidade` : `${percent}% de desconto nas primeiras ${months} mensalidades`;
}
