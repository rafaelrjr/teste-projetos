'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { DatabaseBackup, Download, Loader2, RotateCcw, AlertTriangle } from 'lucide-react';
import {
  startBackupAction,
  stepBackupAction,
  saveBackupSettings,
  getBackupDownloadEntriesAction,
  restoreFromServerBackupAction,
  restoreFilesStepAction,
  prepareRestoreAction,
  restoreRowsAction,
  finishRestoreAction,
} from '@/lib/actions/backup';
import { createClient } from '@/lib/supabase/client';
import { downloadFilesAsZip } from '@/lib/utils/download-files';
import type { BackupRow } from '@/lib/backup/engine';

function formatBytes(n: number) {
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

const RESTORE_ORDER = [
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
];

const STATUS_LABEL = { running: 'Em andamento', completed: 'Concluído', failed: 'Falhou' } as const;

export function BackupPanel({
  backups,
  enabled: initialEnabled,
  intervalDays: initialDays,
}: {
  backups: BackupRow[];
  enabled: boolean;
  intervalDays: number;
}) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(initialEnabled);
  const [days, setDays] = useState(String(initialDays));
  const [settingsMsg, setSettingsMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const [restoreTarget, setRestoreTarget] = useState<
    { kind: 'server'; backup: BackupRow } | { kind: 'zip'; file: File } | null
  >(null);
  const [confirmText, setConfirmText] = useState('');
  const [restoring, setRestoring] = useState(false);

  const busy = progress !== null;
  const resumable = backups.find((b) => b.status === 'running');

  async function runBackup(existing?: BackupRow) {
    setMessage(null);
    try {
      const current = await executeBackup(existing);
      if ('error' in current) {
        setMessage({ ok: false, text: current.error });
      } else if (current.status === 'completed') {
        setMessage({
          ok: true,
          text: current.note
            ? `Backup concluído, mas alguns arquivos não foram copiados. ${current.note}`
            : 'Backup concluído com sucesso.',
        });
      } else {
        setMessage({ ok: false, text: `O backup falhou: ${current.note ?? 'erro desconhecido'}` });
      }
    } catch {
      setMessage({ ok: false, text: 'Falha de conexão durante o backup. Clique em "Continuar backup" para retomar.' });
    } finally {
      setProgress(null);
      router.refresh();
    }
  }

  // Faz um backup inteiro (início + etapas). Devolve o backup final ou uma mensagem de erro.
  async function executeBackup(existing?: BackupRow, protectId?: string): Promise<BackupRow | { error: string }> {
    let current: BackupRow;
    if (existing) {
      current = existing;
    } else {
      setProgress('Preparando os dados...');
      const started = await startBackupAction();
      if (!('backup' in started)) return { error: started.error ?? 'Erro ao iniciar o backup.' };
      current = started.backup;
    }
    while (current.status === 'running') {
      setProgress(`Copiando arquivos... ${current.files_done} de ${current.files_total}`);
      const step = await stepBackupAction(current.id, protectId);
      if (!('backup' in step)) return { error: step.error ?? 'Erro ao continuar o backup.' };
      current = step.backup;
    }
    return current;
  }

  async function runRestore() {
    if (!restoreTarget || confirmText.trim().toUpperCase() !== 'RESTAURAR') return;
    const target = restoreTarget;
    setMessage(null);
    setRestoring(true);
    try {
      // 1) Backup de segurança do estado atual (para poder desfazer a restauração)
      setProgress('Fazendo backup de segurança do estado atual...');
      const safety = await executeBackup(undefined, target.kind === 'server' ? target.backup.id : undefined);
      if ('error' in safety || safety.status !== 'completed') {
        setMessage({
          ok: false,
          text: `Restauração cancelada: o backup de segurança falhou (${'error' in safety ? safety.error : safety.note ?? 'erro desconhecido'}). Nada foi alterado.`,
        });
        return;
      }

      const failedFiles: string[] = [];
      if (target.kind === 'server') {
        setProgress('Restaurando os dados...');
        const data = await restoreFromServerBackupAction(target.backup.id);
        if (!('counts' in data)) {
          setMessage({ ok: false, text: `A restauração dos dados falhou: ${data.error}. Um backup de segurança do estado anterior foi guardado.` });
          return;
        }
        let from = 0;
        for (;;) {
          const step = await restoreFilesStepAction(target.backup.id, from);
          if (!('next' in step)) {
            setMessage({ ok: false, text: `Dados restaurados, mas os arquivos falharam: ${step.error}` });
            return;
          }
          failedFiles.push(...step.failed);
          from = step.next;
          setProgress(`Restaurando arquivos... ${Math.min(from, step.total)} de ${step.total}`);
          if (from >= step.total) break;
        }
      } else {
        const failed = await restoreFromZip(target.file);
        if (typeof failed === 'string') {
          setMessage({ ok: false, text: failed });
          return;
        }
        failedFiles.push(...failed);
      }

      await finishRestoreAction();
      setRestoreTarget(null);
      setConfirmText('');
      setMessage({
        ok: failedFiles.length === 0,
        text:
          failedFiles.length === 0
            ? 'Restauração concluída com sucesso. Recarregue a página para ver os dados restaurados.'
            : `Restauração concluída, mas ${failedFiles.length} arquivo(s) não puderam ser recolocados.`,
      });
    } catch {
      setMessage({
        ok: false,
        text: 'Falha de conexão durante a restauração. Confira os projetos; se algo estiver incompleto, repita a restauração.',
      });
    } finally {
      setRestoring(false);
      setProgress(null);
      router.refresh();
    }
  }

  // Restaura a partir de um .zip baixado antes. Devolve a lista de arquivos que falharam, ou um texto de erro.
  async function restoreFromZip(file: File): Promise<string[] | string> {
    const { default: JSZip } = await import('jszip');
    setProgress('Lendo o arquivo de backup...');
    let zip;
    try {
      zip = await JSZip.loadAsync(file);
    } catch {
      return 'Não foi possível abrir este arquivo. Use um .zip baixado pelo botão "Baixar .zip" deste sistema.';
    }
    // Lê e confere TODAS as tabelas antes de apagar qualquer coisa.
    const tables: [string, Record<string, unknown>[]][] = [];
    for (const table of RESTORE_ORDER) {
      const entry = zip.file(`data/${table}.json`);
      // Backups feitos antes das listas cadastráveis não têm este arquivo — tudo bem.
      if (!entry && ['vocabulary_items', 'project_goals', 'project_disbursements'].includes(table)) continue;
      if (!entry) return 'Este .zip não parece ser um backup deste sistema (faltam dados). Nada foi alterado.';
      try {
        tables.push([table, JSON.parse(await entry.async('string'))]);
      } catch {
        return `O arquivo de dados "${table}" está corrompido. Nada foi alterado.`;
      }
    }

    setProgress('Restaurando os dados...');
    const prep = await prepareRestoreAction();
    if (prep.error) return prep.error;
    for (const [table, rows] of tables) {
      let batch: Record<string, unknown>[] = [];
      let size = 0;
      const flush = async () => {
        if (batch.length === 0) return null;
        const r = await restoreRowsAction(table, batch);
        batch = [];
        size = 0;
        return r.error ?? null;
      };
      for (const row of rows) {
        batch.push(row);
        size += JSON.stringify(row).length;
        if (size > 1_500_000 || batch.length >= 400) {
          const err = await flush();
          if (err) return `A restauração dos dados falhou (${err}). Um backup de segurança do estado anterior foi guardado.`;
        }
      }
      const err = await flush();
      if (err) return `A restauração dos dados falhou (${err}). Um backup de segurança do estado anterior foi guardado.`;
    }

    // Arquivos: sobe direto para o armazenamento os que estiverem faltando.
    const fileEntries = Object.values(zip.files).filter((f) => !f.dir && f.name.startsWith('files/'));
    const supabase = createClient();
    const failed: string[] = [];
    let index = 0;
    let doneCount = 0;
    async function worker() {
      while (index < fileEntries.length) {
        const entry = fileEntries[index++];
        const rest = entry.name.slice('files/'.length);
        const slash = rest.indexOf('/');
        const bucket = rest.slice(0, slash);
        const path = rest.slice(slash + 1);
        try {
          const blob = await entry.async('blob');
          const { error } = await supabase.storage.from(bucket).upload(path, blob, { upsert: false });
          if (error && !/exist|duplicate/i.test(error.message)) failed.push(rest);
        } catch {
          failed.push(rest);
        }
        doneCount++;
        setProgress(`Restaurando arquivos... ${doneCount} de ${fileEntries.length}`);
      }
    }
    await Promise.all([worker(), worker(), worker()]);
    return failed;
  }

  async function handleSaveSettings() {
    setSavingSettings(true);
    setSettingsMsg(null);
    const result = await saveBackupSettings(enabled, Number(days));
    setSettingsMsg(result.error ? { ok: false, text: result.error } : { ok: true, text: 'Programação salva.' });
    setSavingSettings(false);
  }

  async function handleDownload(b: BackupRow) {
    setMessage(null);
    setDownloadingId(b.id);
    try {
      const result = await getBackupDownloadEntriesAction(b.id);
      if (!('entries' in result)) {
        setMessage({ ok: false, text: result.error ?? 'Erro ao preparar o download.' });
        return;
      }
      const stamp = new Date(b.created_at).toISOString().slice(0, 10);
      const { failed } = await downloadFilesAsZip(result.entries, `Backup_${stamp}.zip`, (done, total) =>
        setProgress(`Baixando ${done} de ${total} arquivos...`)
      );
      setMessage(
        failed.length
          ? { ok: false, text: `${failed.length} arquivo(s) não puderam ser baixados e ficaram de fora do .zip.` }
          : { ok: true, text: 'Download do backup concluído.' }
      );
    } catch {
      setMessage({ ok: false, text: 'Não foi possível baixar o backup. Tente novamente.' });
    } finally {
      setProgress(null);
      setDownloadingId(null);
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border border-gray-200 bg-white p-5">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => runBackup()}
          disabled={busy}
          className="flex items-center gap-2 rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-60"
        >
          {busy && downloadingId === null ? <Loader2 size={15} className="animate-spin" /> : <DatabaseBackup size={15} />}
          Fazer backup agora
        </button>
        {resumable && !busy && (
          <button
            type="button"
            onClick={() => runBackup(resumable)}
            className="rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
          >
            Continuar backup ({resumable.files_done} de {resumable.files_total})
          </button>
        )}
        {progress && <span className="text-xs text-gray-500">{progress} Não feche esta página.</span>}
      </div>
      {message && <p className={`text-xs ${message.ok ? 'text-status-ok' : 'text-status-danger'}`}>{message.text}</p>}

      <div className="rounded-lg border border-gray-100 bg-gray-50 p-3">
        <p className="mb-2 text-xs font-semibold text-gray-700">Backup programado</p>
        <div className="flex flex-wrap items-center gap-3 text-sm text-gray-700">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="h-4 w-4" />
            Fazer backup automático a cada
          </label>
          <input
            type="number"
            min={1}
            max={90}
            value={days}
            onChange={(e) => setDays(e.target.value)}
            className="w-16 rounded-md border border-gray-300 px-2 py-1 text-sm"
          />
          <span>dia(s)</span>
          <button
            type="button"
            onClick={handleSaveSettings}
            disabled={savingSettings}
            className="rounded-md border border-gray-300 bg-white px-3 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            {savingSettings ? 'Salvando...' : 'Salvar'}
          </button>
        </div>
        {settingsMsg && (
          <p className={`mt-2 text-xs ${settingsMsg.ok ? 'text-status-ok' : 'text-status-danger'}`}>{settingsMsg.text}</p>
        )}
        <p className="mt-2 text-[11px] text-gray-400">
          O sistema verifica todo dia de manhã e faz o backup quando já passaram os dias escolhidos desde o último.
        </p>
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold text-gray-700">Backups guardados (os 3 mais recentes)</p>
        {backups.length === 0 ? (
          <p className="text-sm text-gray-400">Nenhum backup feito ainda.</p>
        ) : (
          <ul className="divide-y divide-gray-100 text-sm">
            {backups.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2">
                <span className="text-gray-800">{new Date(b.created_at).toLocaleString('pt-BR')}</span>
                <span className="text-xs text-gray-500">
                  {b.trigger === 'automatico' ? 'Automático' : 'Manual'} · {STATUS_LABEL[b.status]}
                </span>
                <span className="text-xs text-gray-400">
                  {b.rows_count} registros · {b.files_total} arquivos · {formatBytes(b.bytes_total)}
                </span>
                {b.status === 'completed' && (
                  <button
                    type="button"
                    onClick={() => handleDownload(b)}
                    disabled={busy}
                    className="ml-auto flex items-center gap-1.5 rounded-md border border-gray-300 px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                  >
                    {downloadingId === b.id ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
                    Baixar .zip
                  </button>
                )}
                {b.status === 'completed' && (
                  <button
                    type="button"
                    onClick={() => { setRestoreTarget({ kind: 'server', backup: b }); setConfirmText(''); }}
                    disabled={busy}
                    className="flex items-center gap-1.5 rounded-md border border-status-danger/40 px-2.5 py-1 text-xs font-medium text-status-danger hover:bg-status-danger/5 disabled:opacity-50"
                  >
                    <RotateCcw size={13} />
                    Restaurar
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="rounded-lg border border-gray-100 bg-gray-50 p-3">
        <p className="mb-2 text-xs font-semibold text-gray-700">Restaurar a partir de um arquivo do computador</p>
        <input
          type="file"
          accept=".zip,application/zip"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) { setRestoreTarget({ kind: 'zip', file: f }); setConfirmText(''); }
            e.target.value = '';
          }}
          className="text-xs"
        />
        <p className="mt-1 text-[11px] text-gray-400">Use um .zip baixado antes pelo botão &quot;Baixar .zip&quot; deste sistema.</p>
      </div>

      {restoreTarget && (
        <div className="rounded-lg border border-status-danger/40 bg-status-danger/5 p-4">
          <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-status-danger">
            <AlertTriangle size={16} />
            Restaurar {restoreTarget.kind === 'server'
              ? `o backup de ${new Date(restoreTarget.backup.created_at).toLocaleString('pt-BR')}`
              : `o arquivo "${restoreTarget.file.name}"`}?
          </p>
          <ul className="mb-3 list-disc space-y-1 pl-5 text-xs text-gray-700">
            <li>Todos os projetos e dados ligados a eles (itens, notas, fotos, documentos, extratos) serão <strong>substituídos</strong> pelo conteúdo do backup. Tudo que foi criado depois dele será perdido.</li>
            <li>Os usuários (logins e permissões) <strong>não</strong> são alterados.</li>
            <li>Antes de restaurar, o sistema faz um backup de segurança do estado atual, para você poder desfazer. {restoreTarget.kind === 'zip' ? 'Esse backup de segurança pode apagar o backup guardado mais antigo.' : ''}</li>
            <li>Não feche a página durante a restauração.</li>
          </ul>
          <label className="mb-1 block text-xs text-gray-700">Para confirmar, digite <strong>RESTAURAR</strong>:</label>
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              disabled={restoring}
              className="w-40 rounded-md border border-gray-300 px-2 py-1 text-sm"
            />
            <button
              type="button"
              onClick={runRestore}
              disabled={restoring || confirmText.trim().toUpperCase() !== 'RESTAURAR'}
              className="flex items-center gap-1.5 rounded-md bg-status-danger px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
            >
              {restoring ? <Loader2 size={13} className="animate-spin" /> : <RotateCcw size={13} />}
              Restaurar agora
            </button>
            <button
              type="button"
              onClick={() => setRestoreTarget(null)}
              disabled={restoring}
              className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs text-gray-700 disabled:opacity-50"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
