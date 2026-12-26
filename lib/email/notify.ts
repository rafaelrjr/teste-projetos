import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/email/send';
import type { Mail } from '@/lib/email/templates';

// E-mails dos administradores de uma instituição (quem recebe avisos de teste e cobrança).
export async function orgAdminEmails(orgId: string): Promise<string[]> {
  const admin = createAdminClient();
  const { data: profiles } = await admin.from('profiles').select('id').eq('organization_id', orgId).eq('role', 'admin');
  const emails: string[] = [];
  for (const p of profiles ?? []) {
    const { data } = await admin.auth.admin.getUserById(p.id as string);
    const e = data?.user?.email;
    if (e) emails.push(e);
  }
  return emails;
}

export async function orgCompanyName(orgId: string): Promise<string> {
  const admin = createAdminClient();
  const { data } = await admin.from('organization_settings').select('company_name').eq('organization_id', orgId).maybeSingle();
  return (data?.company_name as string | undefined) ?? 'sua instituição';
}

// Envia um modelo para os administradores. Nunca lança erro: e-mail é aviso, não pode derrubar o resto.
export async function notifyOrgAdmins(orgId: string, mail: Mail): Promise<void> {
  try {
    const to = await orgAdminEmails(orgId);
    if (to.length === 0) return;
    await sendEmail({ to, subject: mail.subject, html: mail.html, text: mail.text });
  } catch (e) {
    console.error('[email] notifyOrgAdmins', e instanceof Error ? e.message : e);
  }
}
