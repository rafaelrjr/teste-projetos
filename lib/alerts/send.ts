import { createAdminClient } from '@/lib/supabase/admin';
import { notifyOrgAdmins, orgCompanyName } from '@/lib/email/notify';
import { alertsMail } from '@/lib/email/templates';
import { daysBetween, deadlineThreshold, isMonday, plural } from './rules';
import { certificateMark, expiryText, latestCertificates } from './certificates';

type Admin = ReturnType<typeof createAdminClient>;

// Avisos de prazo (no dia em que o marco é atingido) e resumo semanal de pendências (segunda-feira).
// Um e-mail por instituição por dia, no máximo. email_log impede repetição.
export async function sendDeadlineAlerts(): Promise<number> {
  const admin = createAdminClient();
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  // Sem a coluna (SQL ainda não rodado) a consulta falha e nada é enviado.
  const { data: orgs, error } = await admin.from('organization_settings').select('organization_id').eq('email_alerts', true);
  if (error) {
    console.error('[avisos]', error.message);
    return 0;
  }

  let sent = 0;
  for (const o of orgs ?? []) {
    try {
      if (await alertOrganization(admin, o.organization_id as string, today)) sent++;
    } catch (e) {
      console.error('[avisos]', e instanceof Error ? e.message : e);
    }
  }
  return sent;
}

async function alertOrganization(admin: Admin, orgId: string, today: string): Promise<boolean> {
  const [{ data: org }, { data: canWrite }] = await Promise.all([
    admin.from('organizations').select('active').eq('id', orgId).maybeSingle(),
    admin.rpc('org_can_write', { p_org: orgId }),
  ]);
  if (!org?.active || canWrite === false) return false; // conta parada não recebe avisos

  const [{ data: projects }, { data: dismissed }] = await Promise.all([
    admin.from('projects').select('id, code, title, end_date, project_statuses(is_closed)').eq('organization_id', orgId),
    admin.from('dismissed_pendencies').select('project_id, pendency_key').eq('organization_id', orgId),
  ]);
  const active = (projects ?? []).filter((p) => {
    const st = p.project_statuses as unknown as { is_closed: boolean } | null;
    return Boolean(st && !st.is_closed);
  });
  if (active.length === 0) return false;

  const hidden = new Set((dismissed ?? []).map((d) => `${d.project_id}:${d.pendency_key}`));
  const name = (p: { code: string; title: string }) => `${p.code} — ${p.title}`;
  const reserve = async (kind: string, ref: string) => !(await admin.from('email_log').insert({ organization_id: orgId, kind, ref })).error;

  const deadlines: string[] = [];
  for (const p of active) {
    if (!p.end_date || hidden.has(`${p.id}:vigencia`)) continue;
    const mark = deadlineThreshold(today, p.end_date);
    if (mark === null || !(await reserve('prazo', `${p.id}:${p.end_date}:${mark}`))) continue;
    const days = daysBetween(today, p.end_date);
    const when = days > 0 ? `termina em ${plural(days, 'dia', 'dias')}` : days === 0 ? 'termina hoje' : `terminou há ${plural(-days, 'dia', 'dias')}`;
    deadlines.push(`${name(p)}: a vigência ${when}.`);
  }

  const { data: certs } = await admin
    .from('supplier_documents')
    .select('id, project_id, supplier_name, doc_type, expires_at')
    .in('project_id', active.map((p) => p.id))
    .not('expires_at', 'is', null);
  for (const c of latestCertificates(certs ?? [])) {
    const expires = c.expires_at as string;
    const mark = certificateMark(today, expires);
    const p = active.find((x) => x.id === c.project_id);
    if (mark === null || !p || hidden.has(`${p.id}:cert-${c.id}-${expires}`)) continue;
    if (!(await reserve('certidao', `${c.id}:${expires}:${mark}`))) continue;
    deadlines.push(`${name(p)}: certidão de ${c.supplier_name} ${expiryText(today, expires)}.`);
  }

  const summary: string[] = [];
  if (isMonday(today) && (await reserve('resumo', today))) {
    const ids = active.map((p) => p.id);
    const [{ data: invoices }, { data: goals }, { data: reqs }] = await Promise.all([
      admin.from('invoices').select('id, project_id').in('project_id', ids).eq('payment_status', 'pendente'),
      admin.from('project_goals').select('id, project_id, end_date, status').in('project_id', ids),
      admin.from('project_requirements').select('id, project_id').in('project_id', ids).eq('status', 'pendente'),
    ]);
    for (const p of active) {
      type Row = { id: string; project_id: string; end_date?: string | null; status?: string };
      const mine = (rows: Row[] | null, key: string) =>
        (rows ?? []).filter((r) => r.project_id === p.id && !hidden.has(`${p.id}:${key}-${r.id}`));
      const late = mine(goals, 'meta').filter((g) => g.end_date && g.end_date < today && ['nao_iniciada', 'em_andamento'].includes(g.status ?? ''));
      const parts = [
        p.end_date && p.end_date < today ? 'vigência vencida' : null,
        mine(invoices, 'pag').length ? plural(mine(invoices, 'pag').length, 'nota sem pagamento registrado', 'notas sem pagamento registrado') : null,
        late.length ? plural(late.length, 'meta fora do prazo', 'metas fora do prazo') : null,
        mine(reqs, 'req').length ? plural(mine(reqs, 'req').length, 'requisito pendente', 'requisitos pendentes') : null,
      ].filter(Boolean);
      if (parts.length) summary.push(`${name(p)}: ${parts.join(', ')}.`);
    }
  }

  if (deadlines.length === 0 && summary.length === 0) return false;
  await notifyOrgAdmins(orgId, alertsMail({ company: await orgCompanyName(orgId), deadlines, summary }));
  return true;
}
