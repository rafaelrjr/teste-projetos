import { createAdminClient } from '@/lib/supabase/admin';
import { getBackupRow } from '@/lib/backup/engine';

// Restauração: devolve o sistema ao estado de um backup.
// - Projetos e tudo que depende deles (itens, notas, fotos, documentos...) são
//   APAGADOS e recriados a partir do backup.
// - Fontes de recurso, status e dados da instituição são atualizados (não apagados).
// - Tudo é restrito à organização informada (a chave de serviço ignora RLS, então o
//   filtro e o carimbo de organization_id são feitos aqui, em toda gravação).
// - Usuários (login/permissões) NÃO são alterados, para ninguém ficar sem acesso.
// - Histórico de alterações (audit_logs) é preservado.
// - Arquivos: só os que estão faltando são recolocados (o nome de cada arquivo é
//   único, então um arquivo existente já é o mesmo).

type Admin = ReturnType<typeof createAdminClient>;

// Ordem de criação (quem é referenciado vem antes).
export const RESTORE_TABLES = [
  'funding_sources',
  'project_statuses',
  'vocabulary_items',
  'organization_settings',
  'projects',
  'project_documents',
  'project_requirements',
  'project_goals',
  'project_disbursements',
  'budget_items',
  'invoices',
  'invoice_items',
  'project_photos',
  'bank_statements',
  'project_yields',
  'project_filings',
  'project_filing_items',
  'project_filing_files',
  'project_assets',
  'dismissed_pendencies',
  'supplier_documents',
  'audit_logs',
] as const;
export type RestoreTable = (typeof RESTORE_TABLES)[number];

const UPSERT_TABLES: RestoreTable[] = ['funding_sources', 'project_statuses', 'vocabulary_items', 'organization_settings', 'audit_logs'];
// Colunas que apontam para usuários; se o usuário não existir mais, vira vazio.
const USER_COLUMNS = ['responsible_id', 'created_by', 'uploaded_by', 'dismissed_by', 'changed_by', 'updated_by'];
const CHUNK = 400;

export function isRestoreTable(t: string): t is RestoreTable {
  return (RESTORE_TABLES as readonly string[]).includes(t);
}

// Apaga os projetos (e, em cascata, tudo que pertence a eles).
export async function prepareRestore(admin: Admin, organizationId: string) {
  const { error } = await admin.from('projects').delete().eq('organization_id', organizationId);
  if (error) throw new Error(`Não foi possível limpar os projetos atuais: ${error.message}`);
}

export async function restoreRows(
  admin: Admin,
  table: string,
  rows: Record<string, unknown>[],
  organizationId: string
): Promise<number> {
  if (!isRestoreTable(table)) throw new Error(`Tabela não permitida: ${table}`);
  if (rows.length === 0) return 0;

  const { data: profiles } = await admin.from('profiles').select('id').eq('organization_id', organizationId);
  const userIds = new Set(((profiles ?? []) as { id: string }[]).map((p) => p.id));
  let clean = rows.map((row) => {
    const copy: Record<string, unknown> = { ...row, organization_id: organizationId }; // sempre a organização de quem restaura
    for (const col of USER_COLUMNS) {
      if (col in copy && copy[col] && !userIds.has(copy[col] as string)) copy[col] = null;
    }
    return copy;
  });

  // organization_settings tem uma linha por organização: casa pela organização, não pelo id.
  if (table === 'organization_settings') clean = clean.map(({ id: _id, ...rest }) => rest);

  // Linhas de upsert cujo id já existe em OUTRA organização são descartadas — senão
  // um arquivo de backup adulterado poderia sobrescrever dados de outra instituição.
  if (UPSERT_TABLES.includes(table) && table !== 'organization_settings') {
    const ids = clean.map((r) => r.id).filter((v): v is string => typeof v === 'string');
    const foreign = new Set<string>();
    for (let i = 0; i < ids.length; i += CHUNK) {
      const { data } = await admin.from(table).select('id').in('id', ids.slice(i, i + CHUNK)).neq('organization_id', organizationId);
      for (const r of (data ?? []) as { id: string }[]) foreign.add(r.id);
    }
    clean = clean.filter((r) => !foreign.has(r.id as string));
  }

  for (let i = 0; i < clean.length; i += CHUNK) {
    const chunk = clean.slice(i, i + CHUNK);
    const query = UPSERT_TABLES.includes(table)
      ? admin.from(table).upsert(chunk, {
          onConflict: table === 'organization_settings' ? 'organization_id' : 'id',
          ignoreDuplicates: table === 'audit_logs',
        })
      : admin.from(table).insert(chunk);
    const { error } = await query;
    if (error) throw new Error(`Tabela ${table}: ${error.message}`);
  }
  return clean.length;
}

export async function readBackupTable(admin: Admin, backupId: string, table: string): Promise<Record<string, unknown>[]> {
  const { data, error } = await admin.storage.from('backups').download(`${backupId}/data/${table}.json`);
  // Backups feitos antes das listas cadastráveis não têm este arquivo — tudo bem.
  if ((error || !data) && ['vocabulary_items', 'project_goals', 'project_disbursements'].includes(table)) return [];
  if (error || !data) throw new Error(`Backup sem os dados de ${table}.`);
  return JSON.parse(await data.text());
}

// Restaura todas as tabelas a partir de um backup guardado no servidor.
export async function restoreDataFromBackup(backupId: string, organizationId: string): Promise<Record<string, number>> {
  const admin = createAdminClient();
  if (!(await getBackupRow(admin, backupId, organizationId))) throw new Error('Backup não encontrado.');
  // Lê tudo ANTES de apagar qualquer coisa — se faltar algum dado, nada é mexido.
  const all: Record<string, Record<string, unknown>[]> = {};
  for (const table of RESTORE_TABLES) all[table] = await readBackupTable(admin, backupId, table);
  await prepareRestore(admin, organizationId);
  const counts: Record<string, number> = {};
  for (const table of RESTORE_TABLES) counts[table] = await restoreRows(admin, table, all[table], organizationId);
  return counts;
}

type ManifestEntry = { bucket: string; path: string; size: number };

// Recoloca os arquivos que estão faltando, em lotes (dentro do Supabase, sem baixar).
export async function restoreFilesStep(
  backupId: string,
  from: number,
  budgetMs: number,
  organizationId: string
): Promise<{ next: number; total: number; failed: string[] }> {
  const admin = createAdminClient();
  if (!(await getBackupRow(admin, backupId, organizationId))) throw new Error('Backup não encontrado.');
  const { data: blob, error } = await admin.storage.from('backups').download(`${backupId}/manifest.json`);
  if (error || !blob) throw new Error('Lista de arquivos do backup não encontrada.');
  const manifest = JSON.parse(await blob.text()) as ManifestEntry[];

  const startedAt = Date.now();
  const failed: string[] = [];
  let next = from;
  while (next < manifest.length && Date.now() - startedAt < budgetMs) {
    const batch = manifest.slice(next, next + 6);
    const results = await Promise.all(
      batch.map(async (f) => {
        const { error: copyError } = await admin.storage
          .from('backups')
          .copy(`${backupId}/files/${f.bucket}/${f.path}`, f.path, { destinationBucket: f.bucket });
        if (copyError && !/exist|duplicate/i.test(copyError.message)) return `${f.bucket}/${f.path}`;
        return null;
      })
    );
    failed.push(...results.filter((r): r is string => r !== null));
    next += batch.length;
  }
  return { next, total: manifest.length, failed };
}
