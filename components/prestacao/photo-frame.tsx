'use client';

import { useRef, useState } from 'react';
import { Move } from 'lucide-react';
import { updatePhotoFrame } from '@/lib/actions/fotos';

// Miniatura do relatório fotográfico: arrastar move a foto dentro do quadro, o controle
// deslizante aumenta/diminui. O enquadramento fica salvo na foto.
// dateLabel: data a mostrar sobre a miniatura (só para fotos sem a data já estampada na imagem).
export function PhotoFrame({
  photoId,
  url,
  alt,
  x0,
  y0,
  zoom0,
  dateLabel,
}: {
  photoId: string;
  url: string;
  alt: string;
  x0: number;
  y0: number;
  zoom0: number;
  dateLabel: string | null;
}) {
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ px: number; py: number; x: number; y: number } | null>(null);
  const [pos, setPos] = useState({ x: x0, y: y0 });
  const [zoom, setZoom] = useState(zoom0);
  const [msg, setMsg] = useState<string | null>(null);
  const latest = useRef({ ...pos, zoom });
  latest.current = { ...pos, zoom };

  async function persist(next?: Partial<{ x: number; y: number; zoom: number }>) {
    const v = { ...latest.current, ...next };
    const r = await updatePhotoFrame(photoId, v.x, v.y, v.zoom);
    setMsg(r.error ?? null);
  }

  function onDown(e: React.PointerEvent) {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { px: e.clientX, py: e.clientY, x: pos.x, y: pos.y };
  }
  function onMove(e: React.PointerEvent) {
    const d = drag.current;
    const el = box.current;
    if (!d || !el) return;
    const { width, height } = el.getBoundingClientRect();
    // arrastar para a direita mostra mais da esquerda da foto (posição diminui)
    const k = 100 / zoom;
    setPos({
      x: Math.min(100, Math.max(0, d.x - ((e.clientX - d.px) / width) * k)),
      y: Math.min(100, Math.max(0, d.y - ((e.clientY - d.py) / height) * k)),
    });
  }
  function onUp() {
    if (drag.current) {
      drag.current = null;
      void persist();
    }
  }

  return (
    <div>
      <div
        ref={box}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        className="relative aspect-[4/3] w-full cursor-move touch-none overflow-hidden rounded border border-gray-200 bg-gray-50 print:cursor-auto"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt={alt}
          draggable={false}
          className="h-full w-full select-none object-cover"
          style={{ objectPosition: `${pos.x}% ${pos.y}%`, transform: `scale(${zoom})`, transformOrigin: `${pos.x}% ${pos.y}%` }}
        />
        {dateLabel && (
          <span className="absolute bottom-1.5 right-1.5 rounded bg-black/55 px-1.5 py-0.5 text-[11px] font-bold text-white">{dateLabel}</span>
        )}
      </div>
      <div className="mt-1 flex items-center gap-2 text-[11px] text-gray-500 print:hidden">
        <Move size={12} aria-hidden />
        <span>Arraste a foto</span>
        <input
          type="range"
          min={1}
          max={3}
          step={0.05}
          value={zoom}
          aria-label="Aumentar ou diminuir a foto"
          onChange={(e) => setZoom(Number(e.target.value))}
          onPointerUp={() => void persist()}
          onKeyUp={() => void persist()}
          className="h-1 flex-1"
        />
        {msg && <span className="text-red-600">{msg}</span>}
      </div>
    </div>
  );
}
