'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export function QRCodeImg({ data, size = 72 }: { data: string; size?: number }) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(data, { width: size, margin: 2 })
      .then((url) => {
        if (!cancelled) setDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [data, size]);

  if (!dataUrl) {
    return <div style={{ width: size, height: size }} className="bg-gray-100" />;
  }

  // eslint-disable-next-line @next/next/no-img-element
  return <img src={dataUrl} alt="QR Code" width={size} height={size} />;
}
