import Link from 'next/link';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireOwnerPage } from '@/lib/auth/owner';
import { PlanEditor, type PlanEdit } from '@/components/dono/plan-editor';
import { FEATURE_LABEL } from '@/lib/billing/features';
import { PRODUCT_NAME } from '@/lib/product';

export const dynamic = 'force-dynamic';
export const metadata = { title: `Planos e preços · ${PRODUCT_NAME}` };

const money = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export default async function PlanosPage() {
  await requireOwnerPage();
  const admin = createAdminClient();
  const { data } = await admin.from('plans').select('key, name, description, price_cents, price_yearly_cents, features, limits, is_public, active').order('sort_order');
  const plans = (data ?? []) as PlanEdit[];

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-8">
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold text-gray-900">Planos e preços</h1>
          <Link href="/dono" className="text-sm text-gray-600 underline">Voltar ao painel</Link>
        </div>
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          Mudar o preço vale para <b>novas assinaturas e trocas de plano</b>. Quem já assina continua pagando o valor contratado até trocar de plano. Recursos e limites valem para todos na hora.
        </p>
        {plans.map((p) => (
          <details key={p.key} className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
            <summary className="flex cursor-pointer items-center justify-between gap-2 p-4">
              <span className="text-sm font-semibold text-gray-900">{p.name} <span className="font-normal text-gray-500">({p.key})</span></span>
              <span className="text-sm text-gray-600">{money(p.price_cents)}/mês{p.price_yearly_cents ? ` · ${money(p.price_yearly_cents)}/ano` : ''}{!p.active ? ' · inativo' : ''}</span>
            </summary>
            <PlanEditor plan={p} featureLabels={FEATURE_LABEL} />
          </details>
        ))}
      </div>
    </div>
  );
}
