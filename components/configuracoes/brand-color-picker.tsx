'use client';

import { BRAND_PRESETS, isReadableBrand } from '@/lib/utils/color';

// Bolinhas de cores prontas, escolha livre e um botão de exemplo.
export function BrandColorPicker({ color, onChange }: { color: string; onChange: (c: string) => void }) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {BRAND_PRESETS.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => onChange(c)}
            aria-label={`Usar a cor ${c}`}
            aria-pressed={color.toLowerCase() === c.toLowerCase()}
            className={`h-8 w-8 rounded-full border-2 ${color.toLowerCase() === c.toLowerCase() ? 'border-gray-900' : 'border-white ring-1 ring-gray-200'}`}
            style={{ backgroundColor: c }}
          />
        ))}
        <label className="ml-1 flex items-center gap-2 text-xs text-gray-500">
          ou escolha outra
          <input type="color" value={color} onChange={(e) => onChange(e.target.value)} aria-label="Escolher outra cor" className="h-8 w-10 cursor-pointer rounded border border-gray-300" />
        </label>
      </div>
      <div className="mt-2 flex items-center gap-3">
        <span className="rounded-md px-3 py-1.5 text-xs font-medium text-white" style={{ backgroundColor: color }}>
          Botão de exemplo
        </span>
        {!isReadableBrand(color) && <span className="text-xs text-status-danger">Cor clara demais para botões com texto branco.</span>}
      </div>
    </>
  );
}
