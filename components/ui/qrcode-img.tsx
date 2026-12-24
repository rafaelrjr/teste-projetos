'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

// QR Code nítido para impressão: gerado em alta resolução (cada quadradinho com vários pixels),
// correção de erro baixa (menos quadradinhos, cada um maior) e margem de 4 módulos, a mínima
// que os leitores esperam. Mostrado com bordas vivas, sem suavização.
export function QRCodeImg({ data, size = 72 }: { data: string; size?: number }) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(data, { margin: 4, scale: 12, errorCorrectionLevel: 'L' })
      .then((url) => {
        if (!cancelled) setDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [data]);

  if (!dataUrl) {
    return <div style={{ width: size, height: size }} className="bg-gray-100" />;
  }

  // eslint-disable-next-line @next/next/no-img-element
  return <img src={dataUrl} alt="QR Code" width={size} height={size} style={{ imageRendering: 'pixelated' }} />;
}
