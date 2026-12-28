import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendDeadlineAlerts } from '@/lib/alerts/send';
import { runRetention } from '@/lib/billing/retention-run';
import { notifyOrgAdmins, orgCompanyName } from '@/lib/email/notify';
import { trialEndingMail, trialEndedMail } from '@/lib/email/templates';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

const DAY = 86_400_000;

// Chamada todo dia pela Vercel (ver vercel.json). Avisa por e-mail:
//  - 3 dias antes do fim do teste grátis;
//  - no dia em que o teste termina sem assinatura.
// A tabela email_log garante que cada aviso saia uma única vez.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  }

  const admin = createAdminClient();
  const now = Date.now();
  const { data: subs } = await admin
    .from('subscriptions')
    .select('organization_id, trial_ends_at, pending_plan_key')
    .eq('status', 'trialing')
    .not('trial_ends_at', 'is', null);

  let sent = 0;
  for (const s of subs ?? []) {
    const ends = new Date(s.trial_ends_at as string).getTime();
    const orgId = s.organization_id as string;
    const left = Math.ceil((ends - now) / DAY);
    const ref = String(s.trial_ends_at).slice(0, 10);

    let kind: 'trial_ending' | 'trial_ended' | null = null;
    if (left <= 0 && left > -3) kind = 'trial_ended'; // terminou nos últimos dias
    else if (left > 0 && left <= 3) kind = 'trial_ending';
    if (!kind) continue;
    // Quem já escolheu o plano não precisa do "seu teste está acabando".
    if (kind === 'trial_ending' && s.pending_plan_key) continue;

    // Reserva o aviso antes de enviar: se já existe, não repete.
    const { error: dup } = await admin.from('email_log').insert({ organization_id: orgId, kind, ref });
    if (dup) continue;

    const company = await orgCompanyName(orgId);
    const mail =
      kind === 'trial_ending'
        ? trialEndingMail({ company, daysLeft: left, endsOn: new Date(ends).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) })
        : trialEndedMail({ company });
    await notifyOrgAdmins(orgId, mail);
    sent++;
  }
  const alerts = await sendDeadlineAlerts();
  const retention = await runRetention();
  return NextResponse.json({ ok: true, sent, alerts, retention });
}
