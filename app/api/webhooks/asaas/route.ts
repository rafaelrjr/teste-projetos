import { timingSafeEqual } from 'crypto';
import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { patchForEvent, type SubState } from '@/lib/billing/asaas-events';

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
    payment?: { id?: string; subscription?: string | null; customer?: string };
    subscription?: { id?: string };
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'bad request' }, { status: 400 });
  }

  const event = body.event ?? '';
  const subscriptionId = body.payment?.subscription ?? body.subscription?.id ?? null;
  // Eventos sem assinatura (cobranças avulsas) não nos interessam: responde ok.
  if (!event || !subscriptionId) return NextResponse.json({ ok: true, ignored: true });

  const eventId = body.id ?? `${event}:${body.payment?.id ?? subscriptionId}`;
  const admin = createAdminClient();

  const { data: sub } = await admin
    .from('subscriptions')
    .select('organization_id, status, plan_key, pending_plan_key, current_period_end, grace_until')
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

  const patch = patchForEvent(event, sub as SubState, new Date());
  if (patch) {
    const { error } = await admin
      .from('subscriptions')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('organization_id', sub.organization_id);
    if (error) {
      console.error('[asaas-webhook] atualização', error.message);
      await admin.from('billing_events').delete().eq('event_id', eventId); // libera para o reenvio
      return NextResponse.json({ error: 'retry' }, { status: 500 });
    }
  }
  return NextResponse.json({ ok: true });
}
