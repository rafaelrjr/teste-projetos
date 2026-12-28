'use server';

import { revalidatePath } from 'next/cache';
import { createAdminClient } from '@/lib/supabase/admin';
import { currentOwnerEmail } from '@/lib/auth/owner';
import { friendlyError } from '@/lib/utils/errors';
import { normalizeCode } from '@/lib/billing/coupon';
import type { OwnerState } from '@/lib/actions/dono';

const NOT_OWNER = 'Acesso restrito ao dono do sistema.';

export async function createCouponByOwner(_prev: OwnerState, formData: FormData): Promise<OwnerState> {
  if (!(await currentOwnerEmail())) return { error: NOT_OWNER };

  const code = normalizeCode(formData.get('code'));
  const percent = Number(formData.get('percent'));
  const months = Number(formData.get('months') || 1);
  const maxRaw = String(formData.get('max_uses') ?? '').trim();
  const until = String(formData.get('valid_until') ?? '').trim();

  if (!/^[A-Z0-9-]{3,30}$/.test(code)) return { error: 'Código: de 3 a 30 letras, números ou hífen, sem acento.' };
  if (!Number.isInteger(percent) || percent < 1 || percent > 90) return { error: 'Desconto de 1% a 90%. Para dar de graça, use a cortesia.' };
  if (!Number.isInteger(months) || months < 1 || months > 24) return { error: 'Meses com desconto: de 1 a 24.' };
  const max = maxRaw ? Number(maxRaw) : null;
  if (max !== null && (!Number.isInteger(max) || max < 1)) return { error: 'Limite de usos inválido.' };
  if (until && !/^\d{4}-\d{2}-\d{2}$/.test(until)) return { error: 'Data inválida.' };

  const { error } = await createAdminClient().from('coupons').insert({
    code, percent, months, max_uses: max, valid_until: until || null,
    note: String(formData.get('note') ?? '').trim().slice(0, 200) || null,
  });
  if (error) return { error: error.code === '23505' ? 'Já existe um cupom com esse código.' : friendlyError(error) };
  revalidatePath('/dono/cupons');
  return { message: `Cupom ${code} criado.` };
}

export async function toggleCouponByOwner(formData: FormData): Promise<void> {
  if (!(await currentOwnerEmail())) return;
  await createAdminClient()
    .from('coupons')
    .update({ active: formData.get('active') === 'true' })
    .eq('id', String(formData.get('id') ?? ''));
  revalidatePath('/dono/cupons');
}
