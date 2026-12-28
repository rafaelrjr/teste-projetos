import Link from 'next/link';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireOwnerPage } from '@/lib/auth/owner';
import { CouponForm } from '@/components/dono/coupon-form';
import { toggleCouponByOwner } from '@/lib/actions/cupons';
import { brDate } from '@/lib/billing/retention';
import { todayInBrazil } from '@/lib/alerts/certificates';
import { PRODUCT_NAME } from '@/lib/product';

export const dynamic = 'force-dynamic';
export const metadata = { title: `Cupons · ${PRODUCT_NAME}` };

export default async function CuponsPage() {
  await requireOwnerPage();
  const admin = createAdminClient();
  const [{ data: coupons, error }, { data: uses }] = await Promise.all([
    admin.from('coupons').select('*').order('created_at', { ascending: false }),
    admin.from('coupon_redemptions').select('coupon_id, paid_at'),
  ]);
  const today = todayInBrazil();

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-8">
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold text-gray-900">Cupons de desconto</h1>
          <Link href="/dono" className="text-sm text-gray-600 underline">Voltar ao painel</Link>
        </div>
        <p className="rounded-xl border border-gray-200 bg-white p-3 text-sm text-gray-600">
          O cliente digita o código na hora de assinar (Configurações &gt; Plano). No anual, o desconto vale só no primeiro ano. Depois volta ao preço normal.
        </p>
        {error && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Rode o arquivo Atualizacao-cupons.sql no Supabase para usar os cupons.</p>}
        <CouponForm />
        <div className="rounded-2xl border border-gray-200 bg-white p-3 text-sm text-gray-600">
          {(coupons ?? []).length === 0 && <p>Nenhum cupom ainda.</p>}
          {(coupons ?? []).map((c) => {
            const mine = (uses ?? []).filter((u) => u.coupon_id === c.id);
            const expired = c.valid_until && today > c.valid_until;
            return (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 py-2 last:border-0">
                <div>
                  <p className="font-semibold text-gray-900">
                    {c.code} <span className="font-normal">— {c.percent}% por {c.months === 1 ? '1 mês' : `${c.months} meses`}</span>
                  </p>
                  <p className="text-xs">
                    {mine.length}{c.max_uses ? ` de ${c.max_uses}` : ''} usos ({mine.filter((u) => u.paid_at).length} já pagaram)
                    {c.valid_until ? ` · até ${brDate(c.valid_until)}` : ''}
                    {expired ? ' · vencido' : ''}{!c.active ? ' · desativado' : ''}
                    {c.note ? ` · ${c.note}` : ''}
                  </p>
                </div>
                <form action={toggleCouponByOwner}>
                  <input type="hidden" name="id" value={c.id} />
                  <input type="hidden" name="active" value={String(!c.active)} />
                  <button className="rounded-md border border-gray-300 px-3 py-1 text-xs font-medium text-gray-700">{c.active ? 'Desativar' : 'Ativar'}</button>
                </form>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
