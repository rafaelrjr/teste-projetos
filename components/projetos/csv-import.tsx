'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { Download, Upload } from 'lucide-react';
import { importProjects, type ImportPreview } from '@/lib/actions/importar';
import { templateCsv } from '@/lib/utils/csv-projects';

const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// O Excel pode salvar o CSV em UTF-8 ou no padrão antigo do Windows (acentos).
async function readText(file: File) {
  const buffer = await file.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder('windows-1252').decode(buffer);
  }
}

export function CsvImport() {
  const [text, setText] = useState('');
  const [result, setResult] = useState<ImportPreview | null>(null);
  const [pending, start] = useTransition();

  function download() {
    const url = URL.createObjectURL(new Blob([templateCsv()], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'modelo-projetos.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  function run(content: string, save: boolean) {
    start(async () => {
      try {
        setResult(await importProjects(content, save));
      } catch {
        setResult({ error: 'Falha de conexão. Confira a lista de projetos antes de tentar de novo.' });
      }
    });
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setResult(null);
    if (/\.xlsx?$/i.test(file.name)) {
      setResult({ error: 'Este é um arquivo do Excel. Em "Salvar como", escolha CSV e envie de novo.' });
      return;
    }
    const content = await readText(file);
    setText(content);
    run(content, false);
  }

  if (result?.imported) {
    return (
      <div className="rounded-2xl border border-gray-200 bg-white p-5">
        <p className="font-medium text-gray-900">{result.imported} projeto(s) importado(s).</p>
        <Link href="/projetos" className="mt-3 inline-block rounded-md bg-brand px-4 py-2 text-sm font-medium text-white">
          Ver projetos
        </Link>
      </div>
    );
  }

  const ready = result?.projects?.length && !result.errors && !result.error;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-gray-200 bg-white p-5 text-sm text-gray-700">
        <ol className="list-decimal space-y-1 pl-5">
          <li>Baixe a planilha modelo e abra no Excel.</li>
          <li>Preencha um projeto por linha. Apague a linha de exemplo.</li>
          <li>Salve como CSV e escolha o arquivo aqui.</li>
        </ol>
        <p className="mt-2 text-xs text-gray-500">
          Obrigatórios: Código, Ano, Título e Valor aprovado. Fonte, Status e Tipo de termo precisam ter o mesmo nome das listas em Configurações.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={download} className="flex min-h-[44px] items-center gap-2 rounded-md border border-gray-300 px-4 text-sm font-medium">
            <Download size={16} /> Baixar modelo
          </button>
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-md bg-brand px-4 text-sm font-medium text-white">
            <Upload size={16} /> {pending ? 'Conferindo...' : 'Escolher planilha'}
            <input type="file" accept=".csv,.txt,.xlsx,.xls" onChange={onFile} disabled={pending} className="sr-only" />
          </label>
        </div>
      </div>

      {result?.error && <p className="text-sm text-status-danger">{result.error}</p>}
      {result?.errors && (
        <div className="rounded-2xl border border-gray-200 bg-white p-4 text-sm">
          <p className="font-medium text-status-danger">Corrija na planilha e envie de novo. Nada foi gravado.</p>
          <ul className="mt-2 space-y-1 text-gray-700">
            {result.errors.map((e) => <li key={e}>{e}</li>)}
          </ul>
        </div>
      )}
      {ready ? (
        <div className="rounded-2xl border border-gray-200 bg-white p-4">
          <p className="text-sm font-medium text-gray-900">{result.projects!.length} projeto(s) prontos para importar</p>
          <ul className="mt-2 divide-y divide-gray-100 text-sm">
            {result.projects!.map((p) => (
              <li key={p.code} className="flex justify-between gap-3 py-2">
                <span className="min-w-0 truncate">{p.code} — {p.title} ({p.year})</span>
                <span className="shrink-0 text-gray-500">{money(p.approved)}</span>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => run(text, true)} disabled={pending} className="mt-3 min-h-[44px] rounded-md bg-brand px-4 text-sm font-medium text-white disabled:opacity-50">
            {pending ? 'Importando...' : 'Importar projetos'}
          </button>
        </div>
      ) : null}
    </div>
  );
}
