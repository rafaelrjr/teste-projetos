'use client';

import { useState, useTransition } from 'react';
import { setPublicVerification } from '@/lib/actions/verificacao-publica';

// Controle do link aberto pelo QR Code das etiquetas.
export function PublicVerificationCard({
  projectId,
  enabled,
  withFiles,
  readOnly,
}: {
  projectId: string;
  enabled: boolean;
  withFiles: boolean;
  readOnly?: boolean;
}) {
  const [on, setOn] = useState(enabled);
  const [files, setFiles] = useState(withFiles);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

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
      {msg && <p className="mt-2 text-xs text-status-danger">{msg}</p>}
    </div>
  );
}
