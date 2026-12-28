'use server';

import { revalidatePath } from 'next/cache';
import { createAdminClient } from '@/lib/supabase/admin';
import { currentOwnerEmail } from '@/lib/auth/owner';
import { canDelete } from '@/lib/billing/retention';
import { todayInBrazil } from '@/lib/alerts/certificates';
import { friendlyError } from '@/lib/utils/errors';
import type { OwnerState } from '@/lib/actions/dono';

type Admin = ReturnType<typeof createAdminClient>;

async function listFiles(admin: Admin, bucket: string, prefix: string): Promise<string[]> {
  const out: string[] = [];
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await admin.storage.from(bucket).list(prefix, { limit: 100, offset });
    if (error) throw new Error(`Não foi possível listar os arquivos (${bucket}): ${error.message}`);
    for (const item of data ?? []) {
      const full = `${prefix}/${item.name}`;
      if (item.id === null) out.push(...(await listFiles(admin, bucket, full)));
      else out.push(full);
    }
    if (!data || data.length < 100) return out;
  }
}

async function removeFolder(admin: Admin, bucket: string, prefix: string) {
  const files = await listFiles(admin, bucket, prefix);
  for (let i = 0; i < files.length; i += 100) {
    const { error } = await admin.storage.from(bucket).remove(files.slice(i, i + 100));
    if (error) throw new Error(`Não foi possível apagar os arquivos (${bucket}): ${error.message}`);
  }
}

export async function deleteInactiveOrganization(_prev: OwnerState, formData: FormData): Promise<OwnerState> {
  const owner = await currentOwnerEmail();
  if (!owner) return { error: 'Acesso restrito ao dono do sistema.' };
  const id = String(formData.get('organization_id') ?? '');
  const typed = String(formData.get('confirm') ?? '').trim().toLowerCase();

  const admin = createAdminClient();
  const [{ data: org }, { data: canWrite }, { data: sub }, { data: settings }] = await Promise.all([
    admin.from('organizations').select('id, slug, inactive_since, retention_final_at').eq('id', id).maybeSingle(),
    admin.rpc('org_can_write', { p_org: id }),
    admin.from('subscriptions').select('status').eq('organization_id', id).maybeSingle(),
    admin.from('organization_settings').select('company_name, cnpj').eq('organization_id', id).maybeSingle(),
  ]);
  if (!org) return { error: 'Instituição não encontrada.' };
  if (canWrite !== false || sub?.status === 'courtesy') return { error: 'Esta instituição está ativa e não pode ser excluída.' };
  if (!canDelete(org, todayInBrazil())) return { error: 'O prazo ainda não terminou.' };
  if (typed !== org.slug) return { error: `Para confirmar, digite exatamente: ${org.slug}` };

  try {
    const [projects, backups, profiles] = await Promise.all([
      admin.from('projects').select('id').eq('organization_id', id),
      admin.from('backups').select('id').eq('organization_id', id),
      admin.from('profiles').select('id').eq('organization_id', id),
    ]);
    const failed = projects.error ?? backups.error ?? profiles.error;
    if (failed) return { error: friendlyError(failed) };

    // Arquivos primeiro: se algo falhar, a instituição continua na lista e dá para repetir.
    for (const p of projects.data ?? []) await removeFolder(admin, 'project-documents', p.id as string);
    for (const b of backups.data ?? []) await removeFolder(admin, 'backups', b.id as string);
    await removeFolder(admin, 'organization-assets', id);
    await removeFolder(admin, 'tickets', id);

    const { error } = await admin.rpc('purge_organization', { p_org: id });
    if (error) return { error: error.message };

    let leftovers = 0;
    for (const p of profiles.data ?? []) {
      const { error: userError } = await admin.auth.admin.deleteUser(p.id as string);
      if (userError) leftovers++;
    }

    await admin.from('owner_actions').insert({
      owner_email: owner,
      action: 'exclusao',
      details: { name: settings?.company_name ?? org.slug, cnpj: settings?.cnpj ?? null, inactive_since: org.inactive_since },
    });
    revalidatePath('/dono');
    return { message: leftovers ? `Dados excluídos. ${leftovers} login(s) precisam ser apagados no Supabase (Authentication > Users).` : 'Dados excluídos.' };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Erro ao excluir.' };
  }
}
