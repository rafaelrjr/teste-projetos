'use server';

import { requireAdminContext } from '@/lib/auth/require-admin';
import { createAdminClient } from '@/lib/supabase/admin';
import { revalidatePath } from 'next/cache';
import { RESTORE_TABLES, prepareRestore, restoreRows, restoreDataFromBackup, restoreFilesStep } from '@/lib/backup/restore';
import { startBackup, stepBackup, getBackupDownloadEntries, type BackupRow } from '@/lib/backup/engine';

// Admin + organização dele; toda operação abaixo é restrita a essa organização.
const requireAdmin = requireAdminContext;

type Result<T> = { error: string } | ({ error?: undefined } & T);

export async function startBackupAction(): Promise<Result<{ backup: BackupRow }>> {
  try {
    const { organizationId } = await requireAdmin();
    const backup = await startBackup('manual', organizationId);
    revalidatePath('/configuracoes');
    return { backup };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Erro ao iniciar o backup.' };
  }
}

// Cada chamada copia um lote de arquivos (~25s) e devolve o andamento.
export async function stepBackupAction(id: string, protectId?: string): Promise<Result<{ backup: BackupRow }>> {
  try {
    const { organizationId } = await requireAdmin();
    const backup = await stepBackup(id, 25_000, organizationId, protectId);
    if (backup.status !== 'running') revalidatePath('/configuracoes');
    return { backup };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Erro ao continuar o backup.' };
  }
}

export async function saveBackupSettings(enabled: boolean, intervalDays: number): Promise<{ error?: string }> {
  try {
    const { organizationId } = await requireAdmin();
    const days = Math.round(intervalDays);
    if (!Number.isFinite(days) || days < 1 || days > 90) return { error: 'Informe um intervalo entre 1 e 90 dias.' };
    const admin = createAdminClient();
    const { error } = await admin
      .from('backup_settings')
      .upsert({ organization_id: organizationId, enabled, interval_days: days, updated_at: new Date().toISOString() });
    if (error) return { error: error.message };
    revalidatePath('/configuracoes');
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Erro ao salvar.' };
  }
}

export async function getBackupDownloadEntriesAction(
  id: string
): Promise<Result<{ entries: { url: string; fileName: string }[] }>> {
  try {
    const { organizationId } = await requireAdmin();
    const entries = await getBackupDownloadEntries(id, organizationId);
    if (entries.length === 0) return { error: 'Este backup não tem arquivos para baixar.' };
    return { entries };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Erro ao preparar o download.' };
  }
}

// ---------------------------------------------------------------------
// Restauração
// ---------------------------------------------------------------------
function done() {
  revalidatePath('/', 'layout');
}

export async function restoreFromServerBackupAction(id: string): Promise<Result<{ counts: Record<string, number> }>> {
  try {
    const { organizationId } = await requireAdmin();
    const counts = await restoreDataFromBackup(id, organizationId);
    done();
    return { counts };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Erro ao restaurar os dados.' };
  }
}

export async function restoreFilesStepAction(
  id: string,
  from: number
): Promise<Result<{ next: number; total: number; failed: string[] }>> {
  try {
    const { organizationId } = await requireAdmin();
    return await restoreFilesStep(id, from, 25_000, organizationId);
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Erro ao restaurar os arquivos.' };
  }
}

// Restauração a partir de um .zip do computador: o navegador lê o .zip e manda
// os dados aos poucos (limpar -> tabelas na ordem -> arquivos direto ao storage).
export async function prepareRestoreAction(): Promise<{ error?: string }> {
  try {
    const { organizationId } = await requireAdmin();
    await prepareRestore(createAdminClient(), organizationId);
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Erro ao preparar a restauração.' };
  }
}

export async function restoreRowsAction(table: string, rows: Record<string, unknown>[]): Promise<{ error?: string }> {
  try {
    const { organizationId } = await requireAdmin();
    if (!(RESTORE_TABLES as readonly string[]).includes(table)) return { error: `Tabela não permitida: ${table}` };
    await restoreRows(createAdminClient(), table, rows, organizationId);
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Erro ao restaurar os dados.' };
  }
}

export async function finishRestoreAction(): Promise<void> {
  await requireAdmin();
  done();
}
