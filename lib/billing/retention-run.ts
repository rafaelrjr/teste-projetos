import { createAdminClient } from '@/lib/supabase/admin';
import { orgAdminEmails, orgCompanyName } from '@/lib/email/notify';
import { ownerNotifyAddress, sendEmail } from '@/lib/email/send';
import { retentionMail, retentionOwnerMail } from '@/lib/email/templates';
import { isMonday } from '@/lib/alerts/rules';
import { todayInBrazil } from '@/lib/alerts/certificates';
import { FINAL_NOTICE_DAYS, addDays, brDate, deletionDate, noticeStage } from './retention';

// Uma vez por dia: marca quem ficou sem assinatura, avisa os administradores e, quando o prazo
// termina, avisa o dono. Nada é apagado aqui: a exclusão é sempre confirmada em /dono.
export async function runRetention(): Promise<number> {
  const admin = createAdminClient();
  const today = todayInBrazil();
  const { data: orgs, error } = await admin.from('organizations').select('id, inactive_since, retention_stage, retention_final_at');
  if (error) {
    console.error('[retencao]', error.message); // SQL ainda não rodado
    return 0;
  }

  let sent = 0;
  const ready: string[] = [];
  let newlyReady = false;
  for (const o of orgs ?? []) {
    const id = o.id as string;
    const { data: canWrite, error: rpcError } = await admin.rpc('org_can_write', { p_org: id });
    if (rpcError || (canWrite !== true && canWrite !== false)) continue;

    if (canWrite) {
      if (o.inactive_since) await admin.from('organizations').update({ inactive_since: null, retention_stage: 0, retention_final_at: null }).eq('id', id);
      continue;
    }

    const since = (o.inactive_since as string | null) ?? today;
    if (!o.inactive_since) await admin.from('organizations').update({ inactive_since: since }).eq('id', id);

    const stage = noticeStage(since, today);
    let finalAt = o.retention_final_at as string | null;
    if (stage > (o.retention_stage as number)) {
      const date = stage === 3 ? deletionDate(since, today) : deletionDate(since, null);
      const mail = retentionMail({ company: await orgCompanyName(id), date: brDate(date), final: stage === 3 });
      const to = await orgAdminEmails(id);
      // Só marca como avisado se o e-mail saiu; senão tenta de novo amanhã.
      if (to.length && (await sendEmail({ to, subject: mail.subject, html: mail.html, text: mail.text }))) {
        if (stage === 3) finalAt = today;
        await admin.from('organizations').update({ retention_stage: stage, ...(stage === 3 ? { retention_final_at: today } : {}) }).eq('id', id);
        sent++;
      }
    }

    if (finalAt && today >= deletionDate(since, finalAt)) {
      ready.push(await orgCompanyName(id));
      if (today === deletionDate(since, finalAt) || today === addDays(finalAt, FINAL_NOTICE_DAYS)) newlyReady = true;
    }
  }

  const owner = ownerNotifyAddress();
  if (owner && ready.length && (newlyReady || isMonday(today))) {
    const mail = retentionOwnerMail({ companies: ready });
    await sendEmail({ to: owner, subject: mail.subject, html: mail.html, text: mail.text });
  }
  return sent;
}
