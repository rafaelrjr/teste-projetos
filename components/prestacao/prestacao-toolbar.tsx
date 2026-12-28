'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Printer } from 'lucide-react';
import { DOCS, TEMPLATES, TEMPLATE_KEYS, type DocKey, type TemplateKey } from '@/lib/utils/report-templates';

export function PrestacaoToolbar({
  projectId,
  template,
  selected,
  stage,
}: {
  projectId: string;
  template: TemplateKey;
  selected: DocKey[];
  stage?: string | null;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [tpl, setTpl] = useState<TemplateKey>(template);
  const [docs, setDocs] = useState<DocKey[]>(selected);

  function apply(nextTpl: TemplateKey, nextDocs: DocKey[]) {
    const params = new URLSearchParams({ modelo: nextTpl, docs: nextDocs.join(',') });
    if (stage && nextTpl === 'estadual') params.set('etapa', stage);
    startTransition(() => router.replace(`/prestacao-de-contas/${projectId}?${params.toString()}`));
  }

  function changeTemplate(k: TemplateKey) {
    setTpl(k);
    const d = TEMPLATES[k].docs;
    setDocs(d);
    apply(k, d);
  }

  function toggle(d: DocKey) {
    const next = docs.includes(d) ? docs.filter((x) => x !== d) : [...docs, d];
    const ordered = TEMPLATES[tpl].docs.filter((x) => next.includes(x));
    setDocs(ordered);
    if (ordered.length > 0) apply(tpl, ordered);
  }

  return (
    <>
    <div className="sticky top-0 z-10 border-b border-gray-200 bg-white print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-3">
        <Link href={`/projetos/${projectId}`} className="flex items-center gap-1.5 text-sm text-gray-600 hover:text-gray-900">
          <ArrowLeft size={16} /> Voltar ao projeto
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs text-gray-500" htmlFor="modelo">Modelo</label>
          <select
            id="modelo"
            value={tpl}
            onChange={(e) => changeTemplate(e.target.value as TemplateKey)}
            className="rounded-md border border-gray-300 px-2 py-1.5 text-sm"
          >
            {TEMPLATE_KEYS.map((k) => (
              <option key={k} value={k}>{TEMPLATES[k].label}</option>
            ))}
          </select>
          <button type="button" onClick={() => setOpen((o) => !o)} className="rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50">
            Documentos ({docs.length})
          </button>
          <button type="button" onClick={() => window.print()} className="flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-dark">
            <Printer size={15} /> Imprimir / Salvar PDF
          </button>
        </div>
      </div>
      {open && (
        <div className="border-t border-gray-100 px-6 py-3">
          <div className="grid gap-1.5 sm:grid-cols-2">
            {TEMPLATES[tpl].docs.map((d) => (
              <label key={d} className="flex items-start gap-2 text-sm text-gray-800">
                <input type="checkbox" checked={docs.includes(d)} onChange={() => toggle(d)} className="mt-1" />
                <span>
                  {DOCS[d].label}
                  <span className="block text-xs text-gray-500">{DOCS[d].hint}</span>
                </span>
              </label>
            ))}
          </div>
        </div>
      )}
    </div>
    {/* A explicação fica fora da barra fixa: aparece no alto e some ao rolar a página. */}
    <p className="border-b border-gray-200 bg-white px-6 py-2 text-xs print:hidden text-gray-500">
      Os dados vêm do projeto. Os quadros pontilhados são para você escrever direto na tela (ou pedir ajuda à IA); o texto fica guardado neste navegador. No relatório fotográfico, arraste a foto e use o controle para enquadrar a miniatura. A impressão sai sem data/hora e endereço do site; se aparecerem, desmarque "Cabeçalhos e rodapés" nas opções de impressão. Confira com o modelo exigido pelo seu financiador.
    </p>
    </>
  );
}
