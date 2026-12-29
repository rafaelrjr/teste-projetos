'use client';

import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { suggestReportText } from '@/lib/actions/prestacao-ia';

// Áreas de texto livre dentro do documento: o usuário digita direto na página
// antes de imprimir. O texto fica guardado neste navegador (por projeto), para não
// se perder ao recarregar; não vai para o banco de dados.

const Scope = createContext<{ projectId: string; doc: string } | null>(null);

export function AiScope({ projectId, doc, children }: { projectId: string; doc: string; children: React.ReactNode }) {
  return <Scope.Provider value={{ projectId, doc }}>{children}</Scope.Provider>;
}

function storageKey(scope: { projectId: string; doc: string } | null, key: string) {
  return `pc:${scope?.projectId ?? 'x'}:${scope?.doc ?? ''}:${key}`;
}

function useSavedText(ref: React.RefObject<HTMLElement | null>, key: string, scope: { projectId: string; doc: string } | null) {
  const k = storageKey(scope, key);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(k);
      if (saved !== null && ref.current) ref.current.innerText = saved;
    } catch {
      // sem armazenamento: o texto só vale para esta tela
    }
  }, [k, ref]);
  return (value: string) => {
    try {
      if (value.trim()) localStorage.setItem(k, value);
      else localStorage.removeItem(k);
    } catch {
      // ignora
    }
  };
}

export function EditableBlock({
  placeholder,
  lines = 4,
  defaultText,
  ai = true,
}: {
  placeholder: string;
  lines?: number;
  defaultText?: string;
  ai?: boolean;
}) {
  const scope = useContext(Scope);
  const ref = useRef<HTMLDivElement>(null);
  const save = useSavedText(ref, placeholder, scope);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function fill() {
    if (!scope || !ref.current || busy) return;
    setBusy(true);
    setError(null);
    const result = await suggestReportText({
      projectId: scope.projectId,
      doc: scope.doc,
      field: placeholder,
      currentText: ref.current.innerText.trim(),
    });
    setBusy(false);
    if (result.error || !result.text) {
      setError(result.error ?? 'A IA não devolveu texto.');
      return;
    }
    ref.current.innerText = result.text;
    save(result.text);
  }

  return (
    <div className="mb-3">
      <div
        ref={ref}
        contentEditable
        suppressContentEditableWarning
        data-placeholder={placeholder}
        onInput={(e) => save((e.currentTarget as HTMLDivElement).innerText)}
        style={{ minHeight: `${lines * 1.4}rem` }}
        className="editable-block whitespace-pre-wrap rounded border border-dashed border-gray-300 px-2 py-1.5 text-sm text-gray-900 outline-none focus:border-brand print:border-0 print:p-0"
      >
        {defaultText}
      </div>
      {ai && scope && (
        <div className="mt-1 flex items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={fill}
            disabled={busy}
            className="flex items-center gap-1 rounded-md border border-gray-300 px-2 py-1 text-xs text-gray-700 hover:bg-gray-50 disabled:opacity-60"
          >
            <Sparkles size={12} /> {busy ? 'Escrevendo...' : 'Preencher / melhorar com IA'}
          </button>
          {error && <span className="text-xs text-red-600">{error}</span>}
        </div>
      )}
    </div>
  );
}

// Campo curto dentro de uma tabela (ex.: "Destinação / local" de cada bem).
export function EditableCell({ id, placeholder = 'Preencher', defaultText }: { id: string; placeholder?: string; defaultText?: string }) {
  const scope = useContext(Scope);
  const ref = useRef<HTMLSpanElement>(null);
  const save = useSavedText(ref, `cell:${id}`, scope);
  return (
    <span
      ref={ref}
      contentEditable
      suppressContentEditableWarning
      data-placeholder={placeholder}
      onInput={(e) => save((e.currentTarget as HTMLSpanElement).innerText)}
      className="editable-block block min-h-[1.2rem] min-w-[8rem] rounded border border-dashed border-gray-300 px-1 outline-none focus:border-brand print:border-0 print:p-0"
    >
      {defaultText}
    </span>
  );
}
