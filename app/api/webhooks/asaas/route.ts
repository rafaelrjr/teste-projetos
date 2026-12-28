import { timingSafeEqual } from 'crypto';
import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isPaidEvent, patchForEvent, type SubState } from '@/lib/billing/asaas-events';
import { updateSubscription } from '@/lib/billing/asaas';
import { planPriceCents, toCycle } from '@/lib/billing/cycle';
import { notifyOrgAdmins, orgCompanyName } from '@/lib/email/notify';
import { paymentConfirmedMail, paymentOverdueMail, subscriptionCanceledMail } from '@/lib/email/templates';
import { GRACE_DAYS } from '@/lib/billing/asaas-events';

export const dynamic = 'force-dynamic';

function tokenOk(received: string | null): boolean {
  const expected = process.env.ASAAS_WEBHOOK_TOKEN;
  if (!expected || !received) return false;
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

// O Asaas chama esta rota a cada evento de cobrança/assinatura.
export async function POST(request: Request) {
  if (!tokenOk(request.headers.get('asaas-access-token'))) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  let body: {
    id?: string;
    event?: string;
    payment?: { id?: string; subscription?: string | null; customer?: string; externalReference?: string | null; value?: number; originalValue?: number | null };
    subscription?: { id?: string };
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'bad request' }, { status: 400 });
  }

  const event = body.event ?? '';
  const subscriptionId = body.payment?.subscription ?? body.subscription?.id ?? null;
  // Cobrança avulsa de upgrade de plano (diferença proporcional): libera o plano quando paga.
  const ref = body.payment?.externalReference ?? '';
  if (!subscriptionId && ref.startsWith('upgrade:') && (event === 'PAYMENT_CONFIRMED' || event === 'PAYMENT_RECEIVED')) {
    return handleUpgradePaid(body.payment?.id ? `paid:${body.payment.id}` : body.id ?? ref, event, ref, body.payment?.customer ?? null);
  }
  // Demais eventos sem assinatura não nos interessam: responde ok.
  if (!event || !subscriptionId) return NextResponse.json({ ok: true, ignored: true });

  // Boleto e cartão mandam CONFIRMED e depois RECEIVED da mesma cobrança: conta o pagamento uma vez só.
  const paymentId = body.payment?.id;
  const eventId = isPaidEvent(event) && paymentId ? `paid:${paymentId}` : body.id ?? `${event}:${paymentId ?? subscriptionId}`;
  const admin = createAdminClient();

  const { data: sub } = await admin
    .from('subscriptions')
    .select('*')
    .eq('asaas_subscription_id', subscriptionId)
    .maybeSingle();
  if (!sub) return NextResponse.json({ ok: true, ignored: true }); // assinatura que não é (mais) a vigente

  // Já processado? (o Asaas pode reenviar o mesmo aviso)
  const { error: dupError } = await admin
    .from('billing_events')
    .insert({ event_id: eventId, event, organization_id: sub.organization_id });
  if (dupError) {
    if (dupError.code === '23505') return NextResponse.json({ ok: true, duplicate: true });
    console.error('[asaas-webhook] registro do evento', dupError.message);
    return NextResponse.json({ error: 'retry' }, { status: 500 });
  }

  const patch = patchForEvent(
    event,
    sub as SubState,
    new Date(),
    Math.round((body.payment?.originalValue ?? body.payment?.value ?? 0) * 100) || null,
  );
  if (patch) {
    // Acabou o desconto: as próximas cobranças voltam ao valor cheio. Se falhar, o Asaas reenvia o aviso.
    if (patch.discount_left === 0) {
      try {
        const { data: plan } = await admin.from('plans').select('name').eq('key', String(patch.plan_key ?? sub.plan_key)).maybeSingle();
        await updateSubscription(subscriptionId, { value: Number(patch.price_cents) / 100, description: `Peo Projetos — plano ${plan?.name ?? ''}`.trim() });
      } catch (e) {
        console.error('[asaas-webhook] fim do desconto', e instanceof Error ? e.message : e);
        await admin.from('billing_events').delete().eq('event_id', eventId);
        return NextResponse.json({ error: 'retry' }, { status: 500 });
      }
    }
    const { error } = await admin
      .from('subscriptions')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('organization_id', sub.organization_id);
    if (error) {
      console.error('[asaas-webhook] atualização', error.message);
      await admin.from('billing_events').delete().eq('event_id', eventId); // libera para o reenvio
      return NextResponse.json({ error: 'retry' }, { status: 500 });
    }
    if ('discount_left' in patch) {
      await admin.from('coupon_redemptions').update({ paid_at: new Date().toISOString() }).eq('organization_id', sub.organization_id).is('paid_at', null);
    }
    // Aviso por e-mail aos administradores (só quando o estado realmente mudou e nunca derruba o webhook).
    try {
      const company = await orgCompanyName(sub.organization_id);
      if (event === 'PAYMENT_CONFIRMED' || event === 'PAYMENT_RECEIVED') await notifyOrgAdmins(sub.organization_id, paymentConfirmedMail({ company }));
      else if (event === 'PAYMENT_OVERDUE') await notifyOrgAdmins(sub.organization_id, paymentOverdueMail({ company, graceDays: GRACE_DAYS }));
      else if (event === 'SUBSCRIPTION_DELETED' || event === 'SUBSCRIPTION_INACTIVATED') await notifyOrgAdmins(sub.organization_id, subscriptionCanceledMail({ company }));
    } catch (e) {
      console.error('[asaas-webhook] e-mail', e instanceof Error ? e.message : e);
    }
  }
  return NextResponse.json({ ok: true });
}

async function handleUpgradePaid(eventId: string, event: string, ref: string, customer: string | null) {
  const [, orgId, planKey, refCycle, refCents] = ref.split(':');
  if (!orgId || !planKey) return NextResponse.json({ ok: true, ignored: true });
  const admin = createAdminClient();

  const { data: sub } = await admin
    .from('subscriptions')
    .select('*')
    .eq('organization_id', orgId)
    .maybeSingle();
  const { data: plan } = await admin.from('plans').select('key, name, price_cents, price_yearly_cents, active').eq('key', planKey).maybeSingle();
  // Confere que a cobrança é mesmo deste cliente e que a assinatura segue ativa.
  if (!sub || !plan || !plan.active || sub.status === 'courtesy' || sub.status !== 'active' || !sub.asaas_subscription_id || (customer && sub.asaas_customer_id !== customer)) {
    return NextResponse.json({ ok: true, ignored: true });
  }

  // Valor combinado no momento da troca (vai na referência da cobrança).
  const cycle = toCycle(refCycle ?? sub.billing_cycle);
  const cents = Number(refCents) || planPriceCents(plan, cycle);
  if (!cents) return NextResponse.json({ ok: true, ignored: true });

  const { error: dupError } = await admin.from('billing_events').insert({ event_id: eventId, event, organization_id: orgId });
  if (dupError) {
    if (dupError.code === '23505') return NextResponse.json({ ok: true, duplicate: true });
    console.error('[asaas-webhook] registro do evento (upgrade)', dupError.message);
    return NextResponse.json({ error: 'retry' }, { status: 500 });
  }

  try {
    // A próxima cobrança já passa a ser cobrada no valor do plano novo.
    await updateSubscription(sub.asaas_subscription_id, { value: cents / 100, description: `Peo Projetos — plano ${plan.name}` });
    const { error } = await admin
      .from('subscriptions')
      .update({ plan_key: plan.key, price_cents: cents, pending_plan_key: null, pending_cycle: null, pending_price_cents: null, ...((sub.discount_left ?? 0) > 0 ? { discount_left: 0 } : {}), updated_at: new Date().toISOString() })
      .eq('organization_id', orgId);
    if (error) throw new Error(error.message);
  } catch (e) {
    console.error('[asaas-webhook] upgrade', e instanceof Error ? e.message : e);
    await admin.from('billing_events').delete().eq('event_id', eventId);
    return NextResponse.json({ error: 'retry' }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
