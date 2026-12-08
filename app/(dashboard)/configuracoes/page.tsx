import { createClient } from '@/lib/supabase/server';
import { listUsers, getOrganizationSettings } from '@/lib/actions/configuracoes';
import { redirect } from 'next/navigation';
import { UsersPanel } from '@/components/configuracoes/users-panel';
import { BackupPanel } from '@/components/configuracoes/backup-panel';
import { createAdminClient } from '@/lib/supabase/admin';
import type { BackupRow } from '@/lib/backup/engine';
import { OrganizationPanel } from '@/components/configuracoes/organization-panel';
import { VocabularyPanel } from '@/components/configuracoes/vocabulary-panel';
import { getVocabulary } from '@/lib/actions/vocabulario';
import { getLookups } from '@/lib/actions/projetos';

// O backup roda em etapas dentro desta página; precisa do tempo máximo da Vercel.
export const maxDuration = 60;

export default async function ConfiguracoesPage() {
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

  const admin = createAdminClient();
  const [{ data: backupRows }, { data: backupSettings }] = await Promise.all([
    admin.from('backups').select('*').eq('organization_id', myProfile.organization_id).order('created_at', { ascending: false }).limit(5),
    admin.from('backup_settings').select('*').eq('organization_id', myProfile.organization_id).maybeSingle(),
  ]);

  return (
    <div className="max-w-3xl space-y-8">
      <h1 className="text-xl font-semibold text-gray-900">Configurações</h1>

      <section>
        <h2 className="mb-3 text-sm font-bold text-gray-900">Dados da instituição</h2>
        <OrganizationPanel settings={orgSettings} />
      </section>

      <section>
        <h2 className="mb-3 text-sm font-bold text-gray-900">Listas e vocabulário</h2>
        <VocabularyPanel
          vocabulary={vocabulary}
          fundingSources={lookups.fundingSources.map((f: { id: string; name: string; active?: boolean }) => ({ id: f.id, name: f.name, active: f.active !== false }))}
          statuses={lookups.statuses.map((s: { id: string; name: string; active?: boolean }) => ({ id: s.id, name: s.name, active: s.active !== false }))}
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
    </div>
  );
}
