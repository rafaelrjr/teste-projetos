'use client';

import { useState } from 'react';
import { Copy, Check, AlertTriangle } from 'lucide-react';

export type PortalGuideData = {
  key: string;
  label: string;
  description: string;
  missing: string[];
  sections: { section: string; fields: { label: string; hint?: string; required?: boolean; manual?: boolean; text: string }[] }[];
};

// Roteiro de preenchimento: mostra os campos do portal na ordem da tela e o texto pronto de cada um.
export function PortalGuide({ portals, emptyHint = 'Preencha na aba Plano de trabalho.', extras = {} }: {
  portals: PortalGuideData[];
  emptyHint?: string;
  // Conteúdo que só aparece quando o portal está selecionado.
  extras?: Record<string, React.ReactNode>;
}) {
  const [active, setActive] = useState(portals[0]?.key);
  const [copied, setCopied] = useState<string | null>(null);
  const p = portals.find((x) => x.key === active) ?? portals[0];
  if (!p) return null;

  async function copy(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      setTimeout(() => setCopied((c) => (c === id ? null : c)), 1500);
    } catch {
      // sem permissão da área de transferência: a pessoa pode selecionar o texto
    }
  }

  return (
    <div className="space-y-4">
      {portals.length > 1 && <div role="tablist" aria-label="Portal" className="flex flex-wrap gap-2">
        {portals.map((x) => (
          <button
            key={x.key}
            role="tab"
            aria-selected={x.key === p.key}
            type="button"
            onClick={() => setActive(x.key)}
            className={`rounded-md border px-3 py-1.5 text-sm font-medium ${x.key === p.key ? 'border-brand bg-brand-50 text-brand-dark' : 'border-gray-300 text-gray-700 hover:bg-gray-50'}`}
          >
            {x.label}
            {x.missing.length > 0 && <span className="ml-2 rounded-full bg-status-warn-50 px-1.5 py-0.5 text-xs font-semibold text-status-warn">{x.missing.length}</span>}
          </button>
        ))}
      </div>}
      <p className="text-sm text-gray-500">{p.description} Confira sempre com a tela do sistema e com o edital: os portais mudam.</p>

      {/* fica montado ao trocar de portal, para não perder o que foi digitado */}
      {Object.entries(extras).map(([key, node]) => <div key={key} hidden={key !== p.key}>{node}</div>)}

      {p.missing.length > 0 && (
        <div className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <p>Faltam dados para: {p.missing.join('; ')}.</p>
        </div>
      )}

      {p.sections.map((s) => (
        <div key={s.section} className="space-y-2">
          <h3 className="text-sm font-semibold text-gray-900">{s.section}</h3>
          {s.fields.map((f) => {
            const id = `${p.key}:${s.section}:${f.label}`;
            const empty = !f.text.trim();
            return (
              <div key={f.label} className="rounded-lg border border-gray-200 bg-white p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-900">
                      {f.label}
                      {f.required && <span className="ml-1.5 text-xs font-normal text-gray-500">obrigatório</span>}
                    </p>
                    {f.hint && <p className="text-xs text-gray-500">{f.hint}</p>}
                  </div>
                  {!f.manual && <button
                    type="button"
                    disabled={empty}
                    onClick={() => copy(id, f.text)}
                    className="flex shrink-0 items-center gap-1 rounded-md border border-gray-300 px-2 py-1 text-xs text-gray-600 hover:bg-gray-50 disabled:opacity-40"
                  >
                    {copied === id ? <Check size={12} /> : <Copy size={12} />} {copied === id ? 'Copiado' : 'Copiar'}
                  </button>}
                </div>
                {f.manual ? null : empty ? (
                  <p className="mt-2 text-xs text-gray-400">Sem dados. {f.required ? emptyHint : 'Preencha se o edital pedir.'}</p>
                ) : (
                  <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded bg-gray-50 p-2 font-sans text-sm text-gray-800">{f.text}</pre>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
