import { createAdminClient } from '@/lib/supabase/admin';

// Motor do backup. Roda SÓ no servidor, com a chave de serviço (que ignora RLS) —
// por isso TODA leitura aqui é filtrada pela organização (organizationId): um
// backup contém apenas os dados e arquivos de UMA instituição.
// Um backup é uma "pasta" no bucket privado 'backups':
//   {id}/data/{tabela}.json            -> todas as linhas de cada tabela
//   {id}/files/{bucket}/{caminho}      -> cópia dos arquivos (PDFs, fotos, logo)
//   {id}/manifest.json                 -> lista dos arquivos a copiar
// Os arquivos são copiados DENTRO do Supabase (sem baixar), em etapas, para
// caber no tempo limite da Vercel; a cópia continua de onde parou.

const TABLES = [
  'profiles',
  'organization_settings',
  'funding_sources',
  'project_statuses',
  'vocabulary_items',
  'projects',
  'budget_items',
  'project_requirements',
  'project_goals',
  'project_disbursements',
  'project_documents',
  'invoices',
  'invoice_items',
  'project_photos',
  'bank_statements',
  'project_yields',
  'project_filings',
  'project_filing_items',
  'project_filing_files',
  'project_assets',
  'supplier_documents',
  'dismissed_pendencies',
  'audit_logs',
];
const BACKUP_BUCKET = 'backups';
export const KEEP_BACKUPS = 3;
const PAGE = 1000;
const COPY_CONCURRENCY = 6;
const STALE_RUNNING_MS = 15 * 60 * 1000;

type Admin = ReturnType<typeof createAdminClient>;
type ManifestEntry = { bucket: string; path: string; size: number };
export type BackupRow = {
  id: string;
  trigger: 'manual' | 'automatico';
  status: 'running' | 'completed' | 'failed';
  created_at: string;
  updated_at: string;
  finished_at: string | null;
  tables_count: number;
  rows_count: number;
  files_total: number;
  files_done: number;
  bytes_total: number;
  note: string | null;
};

async function upload(admin: Admin, path: string, body: string) {
  const { error } = await admin.storage
    .from(BACKUP_BUCKET)
    .upload(path, new Blob([body], { type: 'application/json' }), { upsert: true, contentType: 'application/json' });
  if (error) throw new Error(`Falha ao gravar ${path}: ${error.message}`);
}

async function dumpTable(admin: Admin, backupId: string, table: string, organizationId: string): Promise<number> {
  const rows: unknown[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await admin
      .from(table)
      .select('*')
      .eq('organization_id', organizationId)
      .order('id')
      .range(from, from + PAGE - 1);
    // Tabela que não existe neste banco (migration antiga que a removeu): guarda vazia, sem travar o backup.
    if (error && /could not find the table|does not exist/i.test(error.message)) break;
    if (error) throw new Error(`Tabela ${table}: ${error.message}`);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }
  await upload(admin, `${backupId}/data/${table}.json`, JSON.stringify(rows));
  return rows.length;
}

// Lista todos os arquivos de um bucket (percorrendo as "pastas").
async function listAllFiles(admin: Admin, bucket: string, prefix = ''): Promise<ManifestEntry[]> {
  const out: ManifestEntry[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await admin.storage.from(bucket).list(prefix, { limit: PAGE, offset });
    if (error) throw new Error(`Listagem do bucket ${bucket}: ${error.message}`);
    for (const item of data ?? []) {
      const full = prefix ? `${prefix}/${item.name}` : item.name;
      if (item.id === null) {
        out.push(...(await listAllFiles(admin, bucket, full)));
      } else {
        const size = Number((item.metadata as { size?: number } | null)?.size ?? 0);
        out.push({ bucket, path: full, size });
      }
    }
    if (!data || data.length < PAGE) break;
  }
  return out;
}

// Só devolve o backup se ele pertencer à organização informada.
export async function getBackupRow(admin: Admin, id: string, organizationId: string): Promise<BackupRow | null> {
  const { data } = await admin.from('backups').select('*').eq('id', id).eq('organization_id', organizationId).maybeSingle();
  return (data as BackupRow | null) ?? null;
}

// Arquivos que pertencem à organização: tudo sob a pasta de cada projeto dela
// (os caminhos começam pelo ID do projeto) + a pasta e o logo dela no bucket público.
async function listOrganizationFiles(admin: Admin, organizationId: string): Promise<ManifestEntry[]> {
  const out: ManifestEntry[] = [];
  const { data: projects } = await admin.from('projects').select('id').eq('organization_id', organizationId);
  for (const p of (projects ?? []) as { id: string }[]) {
    out.push(...(await listAllFiles(admin, 'project-documents', p.id)));
  }
  out.push(...(await listAllFiles(admin, 'organization-assets', organizationId)));
  // Logo antigo, guardado na raiz do bucket (antes de existir pasta por organização).
  const { data: settings } = await admin.from('organization_settings').select('logo_path').eq('organization_id', organizationId).maybeSingle();
  const legacy = settings?.logo_path as string | null | undefined;
  if (legacy && !legacy.includes('/')) out.push({ bucket: 'organization-assets', path: legacy, size: 0 });
  return out;
}

// Começa um backup novo: grava as tabelas e monta a lista de arquivos.
// Se já houver um em andamento (e vivo), devolve ele em vez de criar outro.
export async function startBackup(trigger: 'manual' | 'automatico', organizationId: string): Promise<BackupRow> {
  const admin = createAdminClient();

  const { data: running } = await admin.from('backups').select('*').eq('status', 'running').eq('organization_id', organizationId);
  for (const row of (running ?? []) as BackupRow[]) {
    if (Date.now() - new Date(row.updated_at).getTime() < STALE_RUNNING_MS) return row;
    await admin.from('backups').update({ status: 'failed', note: 'Interrompido antes de terminar.', finished_at: new Date().toISOString() }).eq('id', row.id);
  }

  const { data: created, error } = await admin.from('backups').insert({ trigger, organization_id: organizationId }).select('*').single();
  if (error || !created) throw new Error(error?.message ?? 'Não foi possível iniciar o backup.');
  const row = created as BackupRow;

  try {
    let rowsCount = 0;
    for (const table of TABLES) rowsCount += await dumpTable(admin, row.id, table, organizationId);

    const manifest = await listOrganizationFiles(admin, organizationId);
    await upload(admin, `${row.id}/manifest.json`, JSON.stringify(manifest));

    const { data: updated } = await admin
      .from('backups')
      .update({
        tables_count: TABLES.length,
        rows_count: rowsCount,
        files_total: manifest.length,
        bytes_total: manifest.reduce((s, f) => s + f.size, 0),
        updated_at: new Date().toISOString(),
      })
      .eq('id', row.id)
      .select('*')
      .single();
    return (updated as BackupRow) ?? row;
  } catch (e) {
    await failBackup(admin, row.id, e);
    throw e;
  }
}

async function failBackup(admin: Admin, id: string, e: unknown) {
  await admin
    .from('backups')
    .update({
      status: 'failed',
      note: e instanceof Error ? e.message : 'Erro desconhecido.',
      finished_at: new Date().toISOString(),
    })
    .eq('id', id);
}

// Copia o próximo lote de arquivos, até estourar o tempo informado.
export async function stepBackup(id: string, budgetMs: number, organizationId: string, protectId?: string): Promise<BackupRow> {
  const admin = createAdminClient();
  const startedAt = Date.now();
  let row = await getBackupRow(admin, id, organizationId);
  if (!row) throw new Error('Backup não encontrado.');
  if (row.status !== 'running') return row;

  try {
    const { data: blob, error } = await admin.storage.from(BACKUP_BUCKET).download(`${id}/manifest.json`);
    if (error || !blob) throw new Error('Lista de arquivos do backup não encontrada.');
    const manifest = JSON.parse(await blob.text()) as ManifestEntry[];

    let done = row.files_done;
    const failures: string[] = row.note?.startsWith('Não copiados:') ? row.note.slice(14).split(' | ') : [];

    while (done < manifest.length && Date.now() - startedAt < budgetMs) {
      const batch = manifest.slice(done, done + COPY_CONCURRENCY);
      const results = await Promise.all(
        batch.map(async (f) => {
          const { error: copyError } = await admin.storage
            .from(f.bucket)
            .copy(f.path, `${id}/files/${f.bucket}/${f.path}`, { destinationBucket: BACKUP_BUCKET });
          // "já existe" acontece se um passo anterior foi interrompido — conta como copiado.
          if (copyError && !/exist|duplicate/i.test(copyError.message)) return `${f.bucket}/${f.path}`;
          return null;
        })
      );
      failures.push(...results.filter((r): r is string => r !== null));
      done += batch.length;
      await admin
        .from('backups')
        .update({ files_done: done, updated_at: new Date().toISOString(), note: failures.length ? `Não copiados: ${failures.join(' | ')}`.slice(0, 4000) : null })
        .eq('id', id);
    }

    if (done >= manifest.length) {
      await admin
        .from('backups')
        .update({ status: 'completed', finished_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq('id', id);
      await applyRetention(admin, organizationId, protectId);
    }
  } catch (e) {
    await failBackup(admin, id, e);
  }

  row = (await getBackupRow(admin, id, organizationId)) ?? row;
  return row;
}

async function removeFolder(admin: Admin, prefix: string) {
  const files = await listAllFiles(admin, BACKUP_BUCKET, prefix);
  for (let i = 0; i < files.length; i += 100) {
    await admin.storage.from(BACKUP_BUCKET).remove(files.slice(i, i + 100).map((f) => f.path));
  }
}

// Mantém só os 3 backups concluídos mais recentes; apaga os mais antigos
// (e os que falharam) para não lotar o armazenamento.
export async function applyRetention(admin: Admin, organizationId: string, protectId?: string) {
  const { data: completed } = await admin
    .from('backups')
    .select('id')
    .eq('status', 'completed')
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: false });
  // protectId = backup que está sendo usado numa restauração; nunca é apagado agora
  // (sobra temporariamente um a mais e a limpeza acontece no próximo backup).
  const old = ((completed ?? []) as { id: string }[]).slice(KEEP_BACKUPS).filter((b) => b.id !== protectId);
  const { data: failed } = await admin.from('backups').select('id').eq('status', 'failed').eq('organization_id', organizationId);
  for (const b of [...old, ...((failed ?? []) as { id: string }[])]) {
    await removeFolder(admin, b.id);
    await admin.from('backups').delete().eq('id', b.id);
  }
}

// Lista (com links temporários) todos os arquivos de um backup, para o download em .zip.
export async function getBackupDownloadEntries(id: string, organizationId: string): Promise<{ url: string; fileName: string }[]> {
  const admin = createAdminClient();
  if (!(await getBackupRow(admin, id, organizationId))) throw new Error('Backup não encontrado.');
  const files = await listAllFiles(admin, BACKUP_BUCKET, id);
  const entries: { url: string; fileName: string }[] = [];
  for (let i = 0; i < files.length; i += 300) {
    const chunk = files.slice(i, i + 300);
    const { data } = await admin.storage.from(BACKUP_BUCKET).createSignedUrls(
      chunk.map((f) => f.path),
      60 * 30
    );
    (data ?? []).forEach((s, idx) => {
      if (s.signedUrl) entries.push({ url: s.signedUrl, fileName: chunk[idx].path.slice(id.length + 1) });
    });
  }
  return entries;
}
