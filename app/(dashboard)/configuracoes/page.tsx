import { createClient } from '@/lib/supabase/server';
import { listUsers, getOrganizationSettings } from '@/lib/actions/configuracoes';
import { redirect } from 'next/navigation';
import { UsersPanel } from '@/components/configuracoes/users-panel';
import { BackupPanel } from '@/components/configuracoes/backup-panel';
import { createAdminClient } from '@/lib/supabase/admin';
import type { BackupRow } from '@/lib/backup/engine';
import { OrganizationPanel } from '@/components/configuracoes/organization-panel';
import { AuditPanel, type AuditRow } from '@/components/configuracoes/audit-panel';
import { VocabularyPanel } from '@/components/configuracoes/vocabulary-panel';
import { getVocabulary } from '@/lib/actions/vocabulario';
import { getLookups } from '@/lib/actions/projetos';
import { getEntitlements, getUsage } from '@/lib/billing/entitlements';
import { hasFeature } from '@/lib/billing/features';
import { PlanPanel } from '@/components/billing/plan-panel';
import { asaasConfigured } from '@/lib/billing/asaas';

// O backup roda em etapas dentro desta página; precisa do tempo máximo da Vercel.
export const maxDuration = 60;

export default async function ConfiguracoesPage({ searchParams }: { searchParams: Promise<{ ciclo?: string }> }) {
  const { ciclo } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login');

  const { data: myProfile } = await supabase.from('profiles').select('role, organization_id').eq('id', user.id).single();

  if (myProfile?.role !== 'admin') {
    return (
      <div className="max-w-lg rounded-2xl border border-gray-200 bg-white p-6 text-center">
        <p className="text-sm text-gray-600">
          Esta área é restrita a administradores. Se você precisa de acesso, peça para um
          administrador do sistema ajustar seu papel de usuário.
        </p>
      </div>
    );
  }

  const [users, orgSettings, vocabulary, lookups] = await Promise.all([
    listUsers(),
    getOrganizationSettings(),
    getVocabulary(),
    getLookups(),
  ]);

  const [ent, usage] = await Promise.all([getEntitlements(), getUsage()]);
  const { data: plansRaw } = await supabase.from('plans').select('key, name, description, price_cents, price_yearly_cents, features, limits').eq('is_public', true).order('sort_order');
  const { data: subExtra } = await supabase.from('subscriptions').select('price_cents, pending_cycle, pending_plan_key, asaas_last_invoice_url, asaas_subscription_id').maybeSingle();
  const showAudit = hasFeature(ent, 'audit');
  const showCustomFields = hasFeature(ent, 'custom_fields');
  const showBrandColor = hasFeature(ent, 'brand_color');

  const admin = createAdminClient();
  const { data: auditRaw } = await supabase
    .from('audit_logs')
    .select('id, table_name, action, created_at, old_data, new_data, changed_by')
    .order('created_at', { ascending: false })
    .limit(40);
  const whoIds = Array.from(new Set((auditRaw ?? []).map((r) => r.changed_by).filter(Boolean)));
  const { data: whoProfiles } = whoIds.length
    ? await supabase.from('profiles').select('id, full_name').in('id', whoIds)
    : { data: [] as { id: string; full_name: string }[] };
  const whoName = new Map((whoProfiles ?? []).map((p) => [p.id, p.full_name]));
  const auditRows: AuditRow[] = (auditRaw ?? []).map((r) => ({
    id: r.id,
    table_name: r.table_name,
    action: r.action,
    created_at: r.created_at,
    old_data: r.old_data,
    new_data: r.new_data,
    who: r.changed_by ? whoName.get(r.changed_by) ?? null : null,
  }));

  const [{ data: backupRows }, { data: backupSettings }] = await Promise.all([
    admin.from('backups').select('*').eq('organization_id', myProfile.organization_id).order('created_at', { ascending: false }).limit(5),
    admin.from('backup_settings').select('*').eq('organization_id', myProfile.organization_id).maybeSingle(),
  ]);

  return (
    <div className="max-w-3xl space-y-8">
      <h1 className="text-xl font-semibold text-gray-900">Configurações</h1>

      <section id="plano">
        <h2 className="mb-3 text-sm font-bold text-gray-900">Plano e assinatura</h2>
        <PlanPanel
          entitlements={ent}
          usage={usage}
          plans={(plansRaw ?? []) as never}
          canPay={asaasConfigured()}
          isAdmin
          view={ciclo === 'anual' ? 'yearly' : ciclo === 'mensal' ? 'monthly' : undefined}
          extra={subExtra ? { price_cents: subExtra.price_cents, pending_cycle: subExtra.pending_cycle, pending_plan_key: subExtra.pending_plan_key, asaas_last_invoice_url: subExtra.asaas_last_invoice_url, has_asaas: Boolean(subExtra.asaas_subscription_id) } : null}
        />
      </section>

      <section>
        <h2 className="mb-3 text-sm font-bold text-gray-900">Dados da instituição</h2>
        <OrganizationPanel settings={orgSettings} brandColorEnabled={showBrandColor} />
      </section>

      <section>
        <h2 className="mb-3 text-sm font-bold text-gray-900">Listas e vocabulário</h2>
        <VocabularyPanel
          showCustomFields={showCustomFields}
          vocabulary={vocabulary}
          fundingSources={lookups.fundingSources.map((f: { id: string; name: string; active?: boolean; report_template?: string | null }) => ({ id: f.id, name: f.name, active: f.active !== false, report_template: f.report_template ?? null }))}
          statuses={lookups.statuses.map((s: { id: string; name: string; active?: boolean; is_closed?: boolean; is_running?: boolean }) => ({ id: s.id, name: s.name, active: s.active !== false, is_closed: !!s.is_closed, is_running: !!s.is_running }))}
        />
      </section>

      <section>
        <h2 className="mb-3 text-sm font-bold text-gray-900">Backup</h2>
        <BackupPanel
          backups={(backupRows ?? []) as BackupRow[]}
          enabled={backupSettings?.enabled ?? false}
          intervalDays={backupSettings?.interval_days ?? 7}
        />
      </section>

      <section>
        <h2 className="mb-3 text-sm font-bold text-gray-900">Usuários</h2>
        <UsersPanel users={users} currentUserId={user.id} />
      </section>

      <section>
        <h2 className="mb-3 text-sm font-bold text-gray-900">Registro de alterações</h2>
        {showAudit ? <AuditPanel rows={auditRows} /> : <p className="rounded-2xl border border-gray-200 bg-white p-4 text-sm text-gray-500">O registro de alterações não está incluído no plano atual.</p>}
      </section>
    </div>
  );
}
