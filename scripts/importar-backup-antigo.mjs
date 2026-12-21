#!/usr/bin/env node
// Importa o backup (.zip) do sistema ANTIGO do Asilo Dom Bosco para uma instituição do Peo Projetos.
// Roda no SEU computador (sem limite de tamanho do navegador/Vercel), lendo o .zip do disco.
//
// Uso (na pasta do projeto, com o .env.local preenchido):
//   node scripts/importar-backup-antigo.mjs "C:\caminho\Backup.zip"                     -> simulação (não grava nada)
//   node scripts/importar-backup-antigo.mjs "C:\caminho\Backup.zip" --org <ID>          -> simulação para a instituição
//   node scripts/importar-backup-antigo.mjs "C:\caminho\Backup.zip" --org <ID> --aplicar
//   (acrescente --substituir se a instituição já tiver projetos e você quiser apagá-los antes)
//
// Precisa de NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no .env.local (a chave nunca sai do seu computador).

import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { createClient } from '@supabase/supabase-js';

// ---------- argumentos ----------
const args = process.argv.slice(2);
const zipPath = args.find((a) => !a.startsWith('--') && args[args.indexOf(a) - 1] !== '--org');
const flag = (n) => args.includes(n);
const orgArg = args.includes('--org') ? args[args.indexOf('--org') + 1] : null;
const APLICAR = flag('--aplicar');
const SUBSTITUIR = flag('--substituir');
if (!zipPath) {
  console.error('Informe o arquivo de backup. Ex.: node scripts/importar-backup-antigo.mjs "Backup.zip" --org <ID>');
  process.exit(1);
}

// ---------- .env.local ----------
const env = { ...process.env };
try {
  for (const line of fs.readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in env)) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
} catch {}
const url = env.NEXT_PUBLIC_SUPABASE_URL;
const key = env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('Faltam NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no .env.local.');
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false } });

// ---------- helpers ----------
const TABLES = [
  'funding_sources', 'project_statuses', 'organization_settings', 'projects', 'project_documents',
  'project_requirements', 'budget_items', 'invoices', 'invoice_items', 'project_photos',
  'bank_statements', 'dismissed_pendencies', 'supplier_documents', 'audit_logs',
];
const USER_COLUMNS = ['responsible_id', 'created_by', 'uploaded_by', 'dismissed_by', 'changed_by', 'updated_by'];
const MIME = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml', heic: 'image/heic' };
const CHUNK = 300;
const falha = (m) => { console.error('\n✖ ' + m); process.exit(1); };
async function ok(p, ctx) { const { data, error } = await p; if (error) falha(`${ctx}: ${error.message}`); return data; }

// ---------- 1. instituição de destino ----------
const orgs = await ok(db.from('organization_settings').select('organization_id, company_name'), 'Listando instituições');
if (!orgArg) {
  console.log('Instituições existentes no Peo Projetos:\n');
  for (const o of orgs) console.log(`  ${o.organization_id}   ${o.company_name ?? '(sem nome)'}`);
  falha('Escolha a instituição de destino e rode de novo com  --org <ID>');
}
const org = orgs.find((o) => o.organization_id === orgArg);
if (!org) falha('Esse ID de instituição não existe. Rode sem --org para ver a lista.');
console.log(`Instituição de destino: ${org.company_name}  (${orgArg})`);
console.log(APLICAR ? 'MODO: APLICAR (vai gravar)\n' : 'MODO: SIMULAÇÃO (não grava nada)\n');

// ---------- 2. lê o .zip ----------
if (!fs.existsSync(zipPath)) falha(`Arquivo não encontrado: ${zipPath}`);
console.log(`Lendo ${path.basename(zipPath)} (${(fs.statSync(zipPath).size / 1048576).toFixed(0)} MB)...`);
let zip;
try { zip = await JSZip.loadAsync(fs.readFileSync(zipPath)); } catch (e) { falha('Não consegui abrir o .zip: ' + e.message); }
const data = {};
for (const t of TABLES) {
  const entry = zip.file(`data/${t}.json`);
  if (!entry) { if (['audit_logs', 'dismissed_pendencies', 'supplier_documents'].includes(t)) { data[t] = []; continue; } falha(`O .zip não tem data/${t}.json — não parece um backup do sistema antigo.`); }
  try { data[t] = JSON.parse(await entry.async('string')); } catch { falha(`data/${t}.json está corrompido.`); }
}
const fileEntries = Object.values(zip.files).filter((f) => !f.dir && f.name.startsWith('files/'));
console.log('\nConteúdo do backup:');
for (const t of TABLES) console.log(`  ${t.padEnd(24)} ${data[t].length} linhas`);
console.log(`  ${'arquivos'.padEnd(24)} ${fileEntries.length}`);

// ---------- 3. situação atual do destino ----------
const { count: projetosAtuais } = await db.from('projects').select('id', { count: 'exact', head: true }).eq('organization_id', orgArg);
if (projetosAtuais && !SUBSTITUIR) falha(`A instituição já tem ${projetosAtuais} projeto(s). Para apagá-los e importar o backup, acrescente --substituir.`);
const perfis = await ok(db.from('profiles').select('id').eq('organization_id', orgArg), 'Lendo usuários');
const usuarios = new Set(perfis.map((p) => p.id));
const codigos = new Set(data.projects.map((p) => p.code));
if (codigos.size !== data.projects.length) falha('O backup tem projetos com código repetido.');

if (!APLICAR) {
  console.log('\nSimulação concluída: nada foi gravado.');
  console.log('Se os números acima estão certos, rode de novo acrescentando  --aplicar');
  process.exit(0);
}

// ---------- 4. grava ----------
const limpa = (rows) => rows.map((r) => {
  const c = { ...r, organization_id: orgArg };
  for (const col of USER_COLUMNS) if (col in c && c[col] && !usuarios.has(c[col])) c[col] = null;
  return c;
});
async function gravar(tabela, rows, modo = 'insert', onConflict = 'id') {
  for (let i = 0; i < rows.length; i += CHUNK) {
    const chunk = rows.slice(i, i + CHUNK);
    const q = modo === 'upsert' ? db.from(tabela).upsert(chunk, { onConflict, ignoreDuplicates: tabela === 'audit_logs' }) : db.from(tabela).insert(chunk);
    const { error } = await q;
    if (error) falha(`Tabela ${tabela}: ${error.message}`);
  }
  console.log(`  ✓ ${tabela}: ${rows.length}`);
}

console.log('\nGravando...');
if (projetosAtuais) await ok(db.from('projects').delete().eq('organization_id', orgArg), 'Apagando projetos atuais');

// Fontes de recurso e status: a instituição nova já vem com uma lista padrão (mesmos nomes, ids diferentes).
// Troca pela lista do backup (os projetos apontam para os ids antigos), preservando as marcas de "encerrado/em execução".
const statusNovos = await ok(db.from('project_statuses').select('*').eq('organization_id', orgArg), 'Lendo status');
const porNome = new Map(statusNovos.map((s) => [s.name.trim().toLowerCase(), s]));
const statusBackup = data.project_statuses.map((s) => {
  const atual = porNome.get(String(s.name).trim().toLowerCase());
  return { ...s, is_closed: s.is_closed ?? atual?.is_closed ?? /encerr|conclu|finaliz/i.test(s.name), is_running: s.is_running ?? atual?.is_running ?? /execu/i.test(s.name) };
});
await ok(db.from('project_statuses').delete().eq('organization_id', orgArg), 'Limpando status padrão');
await ok(db.from('funding_sources').delete().eq('organization_id', orgArg), 'Limpando fontes padrão');
await gravar('funding_sources', limpa(data.funding_sources));
await gravar('project_statuses', limpa(statusBackup));

// Dados da instituição: uma linha por instituição (casa por organization_id).
if (data.organization_settings[0]) {
  const { id: _id, ...cfg } = data.organization_settings[0];
  await gravar('organization_settings', [{ ...cfg, organization_id: orgArg }], 'upsert', 'organization_id');
}
for (const t of ['projects', 'project_documents', 'project_requirements', 'budget_items', 'invoices', 'invoice_items', 'project_photos', 'bank_statements', 'dismissed_pendencies', 'supplier_documents']) {
  await gravar(t, limpa(data[t]));
}
await gravar('audit_logs', limpa(data.audit_logs), 'upsert');

// ---------- 5. arquivos ----------
console.log(`\nEnviando ${fileEntries.length} arquivos...`);
let feitos = 0, falhas = [], i = 0;
async function worker() {
  while (i < fileEntries.length) {
    const e = fileEntries[i++];
    const rest = e.name.slice('files/'.length);
    const s = rest.indexOf('/');
    const bucket = rest.slice(0, s), caminho = rest.slice(s + 1);
    try {
      const buf = await e.async('nodebuffer');
      const ext = caminho.split('.').pop().toLowerCase();
      const { error } = await db.storage.from(bucket).upload(caminho, buf, { upsert: true, contentType: MIME[ext] ?? 'application/octet-stream' });
      if (error) falhas.push(`${rest} (${error.message})`);
    } catch (err) { falhas.push(`${rest} (${err.message})`); }
    if (++feitos % 25 === 0 || feitos === fileEntries.length) process.stdout.write(`\r  ${feitos} de ${fileEntries.length}`);
  }
}
await Promise.all([worker(), worker(), worker(), worker()]);
console.log('');
if (falhas.length) { console.log(`\n⚠ ${falhas.length} arquivo(s) não foram enviados:`); falhas.forEach((f) => console.log('  - ' + f)); console.log('Rode o mesmo comando de novo para tentar só reenviar (é seguro repetir, mas use --substituir).'); }

console.log('\nPronto. Entre no sistema e confira os projetos.');
console.log('Obs.: responsáveis/usuários do sistema antigo não são importados (as contas de login são outras); os campos ficam vazios.');
