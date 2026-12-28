// Consulta de um cupom para uma instituição. Só no servidor (usa o cliente administrativo).
import type { createAdminClient } from '@/lib/supabase/admin';
import { todayInBrazil } from '@/lib/alerts/certificates';
import { couponProblem, normalizeCode, type Coupon } from './coupon';

export async function findCoupon(
  admin: ReturnType<typeof createAdminClient>,
  rawCode: string,
  orgId: string,
): Promise<{ coupon: Coupon; error?: undefined } | { coupon?: undefined; error: string }> {
  const code = normalizeCode(rawCode);
  const { data } = await admin.from('coupons').select('id, code, percent, months, valid_until, max_uses, active').eq('code', code).maybeSingle();
  const coupon = data as Coupon | null;
  let uses = 0;
  let alreadyPaid = false;
  if (coupon) {
    const { data: used } = await admin.from('coupon_redemptions').select('organization_id, paid_at').eq('coupon_id', coupon.id);
    const rows = used ?? [];
    uses = rows.filter((r) => r.organization_id !== orgId).length;
    alreadyPaid = rows.some((r) => r.organization_id === orgId && r.paid_at);
  }
  const problem = couponProblem(coupon, { today: todayInBrazil(), uses, alreadyPaid });
  return problem || !coupon ? { error: problem ?? 'Cupom não encontrado.' } : { coupon };
}
