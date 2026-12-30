'use client';

import { useActionState, useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { Copy, Paperclip, Pencil, Trash2 } from 'lucide-react';
import { deleteAsset, deleteFilingFile, importAssets, saveAnswer, saveAsset, saveFiling, uploadFilingFile, type SigefState } from '@/lib/actions/sigef';
import { getStatementFileUrl } from '@/lib/actions/bancario';
import { PortalGuide } from '@/components/projetos/portal-guide';
import { sigefPrestacaoGuide } from '@/lib/prestacao/sigef-roteiro';
import {
  ANSWER_LABEL, CHECKLIST, DESTINATIONS, STAGES, STAGE_LABEL, assetPlace,
  type Answer, type Asset, type Filing, type FilingAnswer, type FilingFile, type Source, type Stage,
} from '@/lib/prestacao/sigef';

export type SystemFile = { path: string; label: string };
type Props = {
  projectId: string;
  termNumber: string;
  initial: Stage | null;
  filings: Filing[];
  answers: FilingAnswer[];
  files: FilingFile[];
  assets: Asset[];
  system: Record<Stage, Partial<Record<Source, SystemFile[]>>>;
  warnings: string[];
};

const input = 'mt-1 block w-full min-w-0 rounded-md border border-gray-300 bg-white px-3 py-2 text-base sm:text-sm';
const card = 'rounded-xl border border-gray-200 bg-white p-4';

async function openFile(path: string) {
  const url = await getStatementFileUrl(path);
  if (url) window.location.assign(url);
  else alert('Não foi possível abrir o arquivo.');
}

export function SigefPanel(props: Props) {
  const [open, setOpen] = useState<Record<Stage, boolean>>({ parcial: props.initial === 'parcial', final: props.initial === 'final' });
  return (
    <div className="mx-auto mb-6 max-w-4xl space-y-4 print:hidden">
      <div className={card}>
        <p className="text-sm font-semibold text-gray-900">Qual prestação de contas do SIGEF?</p>
        <div className="mt-2 flex gap-6">
          {STAGES.map((s) => (
            <label key={s} className="flex items-center gap-2 text-sm text-gray-800">
              <input type="checkbox" className="h-5 w-5" checked={open[s]} onChange={() => setOpen((o) => ({ ...o, [s]: !o[s] }))} />
              {STAGE_LABEL[s].toUpperCase()}
            </label>
          ))}
        </div>
      </div>
      {STAGES.filter((s) => open[s]).map((s) => <StagePanel key={s} stage={s} {...props} />)}
    </div>
  );
}

function StagePanel({ stage, projectId, termNumber, filings, answers, files, assets, system, warnings }: Props & { stage: Stage }) {
  const filing = filings.find((f) => f.stage === stage);
  const [state, action, saving] = useActionState<SigefState, FormData>(saveFiling, {});
  const [report, setReport] = useState(filing?.object_report ?? '');
  const [copied, setCopied] = useState(false);
  const items = CHECKLIST[stage];
  const answered = answers.filter((a) => a.stage === stage && a.answer).length;

  return (
    <section className="space-y-4 rounded-2xl border-2 border-brand/30 bg-gray-50 p-3 sm:p-4">
      <h2 className="text-base font-bold text-gray-900">Prestação de contas {STAGE_LABEL[stage].toLowerCase()}</h2>

      {warnings.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          {warnings.map((w) => <p key={w}>{w}</p>)}
        </div>
      )}

      <form action={action} className={`${card} space-y-3 text-sm text-gray-700`}>
        <input type="hidden" name="project_id" value={projectId} />
        <input type="hidden" name="stage" value={stage} />
        <div className="grid gap-3 sm:grid-cols-2">
          <label>Período: início<input type="date" name="period_start" defaultValue={filing?.period_start ?? ''} className={input} /></label>
          <label>Período: fim<input type="date" name="period_end" defaultValue={filing?.period_end ?? ''} className={input} /></label>
        </div>
        <label className="block">Relatório de cumprimento do objeto
          <textarea name="object_report" rows={6} value={report} onChange={(e) => setReport(e.target.value)} className={input}
            placeholder="Atividades realizadas, metas propostas x resultados e justificativas. É o texto da aba Objeto do SIGEF." />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <button disabled={saving} className="rounded-md bg-brand px-4 py-2 font-medium text-white disabled:opacity-50">{saving ? 'Salvando...' : 'Salvar'}</button>
          <button type="button" disabled={!report.trim()} className="flex items-center gap-1 rounded-md border border-gray-300 px-3 py-2 disabled:opacity-40"
            onClick={() => navigator.clipboard.writeText(report).then(() => setCopied(true), () => {})}>
            <Copy size={14} /> {copied ? 'Copiado' : 'Copiar texto'}
          </button>
          <Link href={`/prestacao-de-contas/${projectId}?modelo=estadual&etapa=${stage}`} className="text-brand-dark underline">
            Ver documentos prontos para imprimir
          </Link>
          {state.error && <span className="text-status-danger">{state.error}</span>}
          {state.message && <span className="text-green-700">{state.message}</span>}
        </div>
      </form>

      <Assets projectId={projectId} assets={assets} />

      <details className={card}>
        <summary className="cursor-pointer text-sm font-semibold text-gray-900">Roteiro para preencher no SIGEF</summary>
        <div className="mt-3">
          <PortalGuide portals={[sigefPrestacaoGuide(stage, { termNumber, report, assets, answers })]} emptyHint="Preencha nesta tela ou no cadastro do projeto." />
        </div>
      </details>

      <div className={card}>
        <p className="text-sm font-semibold text-gray-900">Checklist oficial — {answered} de {items.length} respondidos</p>
        <ul className="mt-2 divide-y divide-gray-100">
          {items.map((it) => (
            <Item key={it.no} projectId={projectId} stage={stage} item={it}
              answer={answers.find((a) => a.stage === stage && a.item_no === it.no)?.answer ?? null}
              files={files.filter((f) => f.stage === stage && f.item_no === it.no)}
              systemFiles={(it.source && system[stage][it.source]) || []} />
          ))}
        </ul>
      </div>
    </section>
  );
}

function Item({ projectId, stage, item, answer, files, systemFiles }: {
  projectId: string; stage: Stage; item: (typeof CHECKLIST)['parcial'][number];
  answer: Answer | null; files: FilingFile[]; systemFiles: SystemFile[];
}) {
  const [value, setValue] = useState<string>(answer ?? '');
  const [busy, start] = useTransition();
  useEffect(() => setValue(answer ?? ''), [answer]);

  function choose(v: string) {
    const before = value;
    setValue(v);
    start(async () => {
      const r = await saveAnswer(projectId, stage, item.no, v);
      if (r.error) { setValue(before); alert(r.error); }
    });
  }

  function upload(file: File) {
    const data = new FormData();
    data.set('project_id', projectId);
    data.set('stage', stage);
    data.set('item_no', String(item.no));
    data.set('file', file);
    start(async () => {
      const r = await uploadFilingFile(data);
      if (r.error) alert(r.error);
    });
  }

  return (
    <li className="space-y-1.5 py-3 text-sm">
      <p className="text-gray-900"><strong>{item.no}.</strong> {item.label}</p>
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label={`Resposta do item ${item.no}`} value={value} onChange={(e) => choose(e.target.value)} className="rounded-md border border-gray-300 bg-white px-2 py-1.5">
          <option value="">Responder…</option>
          {(Object.keys(ANSWER_LABEL) as Answer[]).map((a) => <option key={a} value={a}>{ANSWER_LABEL[a]}</option>)}
        </select>
        <label className="flex cursor-pointer items-center gap-1 rounded-md border border-gray-300 px-2 py-1.5 text-gray-700">
          <Paperclip size={14} /> {busy ? 'Aguarde...' : 'Anexar'}
          <input type="file" accept="application/pdf,image/*" className="sr-only" disabled={busy}
            onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ''; }} />
        </label>
      </div>
      {stage === 'parcial' && item.source === 'relatorio' && (
        <p className="text-xs">
          <Link href={`/prestacao-de-contas/${projectId}?modelo=estadual&etapa=parcial&docs=relatorio_parcial`} className="text-brand-dark underline">
            Abrir o modelo do relatório parcial
          </Link>
        </p>
      )}
      {files.map((f) => (
        <p key={f.id} className="flex items-center gap-2 text-xs">
          <button type="button" onClick={() => openFile(f.file_path)} className="truncate text-brand-dark underline">{f.file_name}</button>
          <button type="button" aria-label="Remover arquivo" className="text-gray-400"
            onClick={() => { if (confirm('Remover este arquivo?')) start(async () => { const r = await deleteFilingFile(f.id, projectId); if (r.error) alert(r.error); }); }}>
            <Trash2 size={13} />
          </button>
        </p>
      ))}
      {systemFiles.length > 0 && (
        <details className="text-xs">
          <summary className="cursor-pointer text-gray-600">Já no sistema: {systemFiles.length} arquivo(s)</summary>
          <ul className="mt-1 space-y-1 pl-3">
            {systemFiles.map((f) => (
              <li key={f.path}><button type="button" onClick={() => openFile(f.path)} className="text-left text-brand-dark underline">{f.label}</button></li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}

const ASSET_FIELDS: [keyof Asset, string][] = [
  ['proof', 'Comprovante de doação/devolução'], ['place_name', 'Nome do local'], ['cep', 'CEP'], ['address', 'Endereço'],
  ['address_number', 'Número'], ['complement', 'Complemento'], ['district', 'Bairro'], ['city', 'Município'], ['uf', 'UF'],
];

function Assets({ projectId, assets }: { projectId: string; assets: Asset[] }) {
  const [editing, setEditing] = useState<Asset | 'new' | null>(null);
  const [state, action, saving] = useActionState<SigefState, FormData>(saveAsset, {});
  const [busy, start] = useTransition();
  const [notice, setNotice] = useState('');
  useEffect(() => { if (state.message) setEditing(null); }, [state]);

  // Um bem novo já vem com o local do último, para não digitar o endereço de novo.
  const current = editing && editing !== 'new' ? editing : null;
  const base: Partial<Asset> = current ?? (assets.length ? { ...assets[assets.length - 1], name: '', quantity: 1, unit: '' } : {});

  return (
    <div className={`${card} space-y-2 text-sm`}>
      <p className="font-semibold text-gray-900">Bens permanentes (valem para a parcial e a final)</p>
      {assets.map((a) => (
        <div key={a.id} className="flex items-start gap-2 border-b border-gray-100 py-2">
          <div className="min-w-0 flex-1">
            <p className="text-gray-900">{Number(a.quantity).toLocaleString('pt-BR')} {a.unit ?? ''} — {a.name}</p>
            <p className="text-xs text-gray-500">{[a.destination, assetPlace(a)].filter(Boolean).join(' · ') || 'Falta informar destinação e local'}</p>
          </div>
          <button type="button" aria-label="Editar bem" onClick={() => setEditing(a)} className="p-1 text-gray-500"><Pencil size={15} /></button>
          <button type="button" aria-label="Remover bem" className="p-1 text-gray-400"
            onClick={() => { if (confirm('Remover este bem da lista?')) start(async () => { const r = await deleteAsset(a.id, projectId); if (r.error) alert(r.error); }); }}>
            <Trash2 size={15} />
          </button>
        </div>
      ))}
      {!editing && (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} className="rounded-md bg-brand px-3 py-2 font-medium text-white disabled:opacity-50"
            onClick={() => start(async () => { const r = await importAssets(projectId); setNotice(r.error ?? r.message ?? ''); })}>
            Trazer do orçamento
          </button>
          <button type="button" onClick={() => setEditing('new')} className="rounded-md border border-gray-300 px-3 py-2">Adicionar bem</button>
        </div>
      )}
      {notice && <p className="text-xs text-gray-600">{notice}</p>}
      {editing && (
        <form key={current?.id ?? 'new'} action={action} className="grid gap-3 pt-2 text-gray-700 sm:grid-cols-2">
          <input type="hidden" name="project_id" value={projectId} />
          <input type="hidden" name="asset_id" value={current?.id ?? ''} />
          <label className="sm:col-span-2">Bem<input name="name" required defaultValue={base.name ?? ''} className={input} /></label>
          <label>Quantidade<input name="quantity" type="number" step="0.001" min="0.001" required defaultValue={String(Number(base.quantity ?? 1))} className={input} /></label>
          <label>Unidade de medida<input name="unit" defaultValue={base.unit ?? ''} className={input} /></label>
          <label className="sm:col-span-2">Destinação do bem
            <select name="destination" defaultValue={base.destination ?? ''} className={input}>
              <option value="">Escolher…</option>
              {DESTINATIONS.map((d) => <option key={d}>{d}</option>)}
            </select>
          </label>
          {ASSET_FIELDS.map(([name, label]) => (
            <label key={name}>{label}<input name={name} defaultValue={String(base[name] ?? '')} className={input} /></label>
          ))}
          <div className="flex gap-2 sm:col-span-2">
            <button disabled={saving} className="rounded-md bg-brand px-4 py-2 font-medium text-white disabled:opacity-50">{saving ? 'Salvando...' : 'Salvar bem'}</button>
            <button type="button" onClick={() => setEditing(null)} className="rounded-md border border-gray-300 px-3 py-2">Cancelar</button>
          </div>
          {state.error && <p className="text-status-danger">{state.error}</p>}
        </form>
      )}
    </div>
  );
}
