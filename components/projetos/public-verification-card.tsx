'use client';

import { useState, useTransition } from 'react';
import { savePublicPageContent, setPublicVerification } from '@/lib/actions/verificacao-publica';
import { ALL_PUBLIC_SECTIONS, PUBLIC_SECTIONS, type PublicSection } from '@/lib/public-page/sections';

// Controle do link aberto pelo QR Code das etiquetas.
export function PublicVerificationCard({
  projectId,
  enabled,
  withFiles,
  readOnly,
  sections,
  message,
}: {
  projectId: string;
  enabled: boolean;
  withFiles: boolean;
  readOnly?: boolean;
  sections: PublicSection[];
  message: string;
}) {
  const [on, setOn] = useState(enabled);
  const [files, setFiles] = useState(withFiles);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [shown, setShown] = useState<PublicSection[]>(sections);
  const [text, setText] = useState(message);
  const [saved, setSaved] = useState<string | null>(null);

  function saveContent() {
    setSaved(null);
    startTransition(async () => {
      const res = await savePublicPageContent(projectId, shown, text);
      setSaved(res.error ?? res.message ?? null);
    });
  }

  function save(nextOn: boolean, nextFiles: boolean) {
    const prev = { on, files };
    setOn(nextOn);
    setFiles(nextOn && nextFiles);
    setMsg(null);
    startTransition(async () => {
      const res = await setPublicVerification(projectId, nextOn, nextFiles);
      if (res.error) {
        setOn(prev.on);
        setFiles(prev.files);
        setMsg(res.error);
      }
    });
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-gray-900">Página pública do QR Code</p>
          <p className="mt-0.5 text-xs text-gray-500">
            Quem escanear o QR Code da etiqueta vê o projeto, os itens e as fotos, sem precisar de login. Fica desligada até você ligar.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Página pública do QR Code"
          disabled={readOnly || pending}
          onClick={() => save(!on, files)}
          className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50 ${on ? 'bg-brand' : 'bg-gray-300'}`}
        >
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} />
        </button>
      </div>
      {on && (
        <label className="mt-3 flex items-start gap-2 text-xs text-gray-600">
          <input type="checkbox" checked={files} disabled={readOnly || pending} onChange={(e) => save(on, e.target.checked)} className="mt-0.5" />
          <span>Mostrar também os arquivos das notas fiscais, comprovantes de pagamento e extratos bancários.</span>
        </label>
      )}
      {on && (
        <details className="mt-3 border-t border-gray-100 pt-3">
          <summary className="cursor-pointer text-xs font-medium text-brand">Escolher o que aparece</summary>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {ALL_PUBLIC_SECTIONS.map((key) => (
              <label key={key} className="flex items-center gap-2 text-xs text-gray-700">
                <input
                  type="checkbox"
                  checked={shown.includes(key)}
                  disabled={readOnly || pending}
                  onChange={(e) => { setSaved(null); setShown((prev) => (e.target.checked ? [...prev, key] : prev.filter((k) => k !== key))); }}
                />
                {PUBLIC_SECTIONS[key]}
              </label>
            ))}
          </div>
          <label className="mt-3 block text-xs text-gray-600">
            Mensagem no topo da página (opcional)
            <textarea value={text} maxLength={600} rows={3} disabled={readOnly || pending} onChange={(e) => { setSaved(null); setText(e.target.value); }} className="mt-1 w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm" />
          </label>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            {!readOnly && (
              <button type="button" disabled={pending} onClick={saveContent} className="rounded-md bg-brand px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50">
                {pending ? 'Salvando...' : 'Salvar'}
              </button>
            )}
            <a href={`/verificar/${projectId}`} target="_blank" rel="noreferrer" className="text-xs text-brand underline">Ver como fica</a>
            {saved && <span role="status" className="text-xs text-gray-500">{saved}</span>}
          </div>
        </details>
      )}
      {msg && <p className="mt-2 text-xs text-status-danger">{msg}</p>}
    </div>
  );
}
