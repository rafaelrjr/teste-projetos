'use client';

import { useState, useTransition } from 'react';
import { saveCoverFields } from '@/lib/actions/plano';
import { COVER_OPTIONS, type CoverKey } from '@/lib/utils/capa';

// Escolha do que aparece na capa do projeto impresso, como nas etiquetas.
export function CoverPicker({ projectId, selected, readOnly }: { projectId: string; selected: CoverKey[]; readOnly: boolean }) {
  const [keys, setKeys] = useState<CoverKey[]>(selected);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  function toggle(k: CoverKey) {
    const next = keys.includes(k) ? keys.filter((x) => x !== k) : [...keys, k];
    setKeys(next);
    setMsg(null);
    start(async () => {
      const r = await saveCoverFields(projectId, next);
      setMsg(r.error ?? 'Salvo.');
    });
  }

  const group = (kind: 'line' | 'block', title: string) => (
    <div>
      <p className="mb-1.5 text-xs font-medium text-gray-600">{title}</p>
      <div className="flex flex-wrap gap-x-4 gap-y-1.5">
        {COVER_OPTIONS.filter((o) => o.kind === kind).map((o) => (
          <label key={o.key} className="flex items-center gap-1.5 text-sm text-gray-700">
            <input type="checkbox" checked={keys.includes(o.key)} disabled={readOnly || pending} onChange={() => toggle(o.key)} />
            {o.label}
          </label>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-3">
      {group('line', 'Na linha abaixo do título (só aparece o que estiver preenchido no projeto)')}
      {group('block', 'No rodapé da capa')}
      {msg && <p className="text-xs text-gray-500">{msg}</p>}
    </div>
  );
}
