'use client';

import exifr from 'exifr';
import { resizeAndCompressImage } from '@/lib/utils/image-resize';

// Data em que a FOTO foi tirada, lida dos metadados (EXIF) da câmera/celular.
// Prints, imagens de WhatsApp e fotos editadas costumam não ter; nesse caso devolve null.
export async function readCaptureDate(file: File): Promise<Date | null> {
  try {
    const exifData = await exifr.parse(file, { pick: ['DateTimeOriginal', 'CreateDate'] }).catch(() => null);
    const captureDate: unknown = exifData?.DateTimeOriginal ?? exifData?.CreateDate ?? null;
    if (captureDate instanceof Date && !Number.isNaN(captureDate.getTime())) return captureDate;
  } catch {
    // sem metadados
  }
  return null;
}

// "AAAA-MM-DD" (campo de data) -> Date ao meio-dia, para não virar o dia anterior por fuso.
export function dateFromInput(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
}

function isoDay(d: Date) {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function drawDateStamp(ctx: CanvasRenderingContext2D, canvasWidth: number, canvasHeight: number, dateLabel: string) {
  // Caixa semi-transparente com o texto da data, canto inferior direito —
  // tamanho proporcional à imagem, pra ficar legível em qualquer resolução.
  const fontSize = Math.max(18, Math.round(canvasWidth * 0.028));
  ctx.font = `bold ${fontSize}px sans-serif`;
  const textWidth = ctx.measureText(dateLabel).width;
  const paddingX = fontSize * 0.6;
  const paddingY = fontSize * 0.45;
  const margin = fontSize * 0.6;
  const boxWidth = textWidth + paddingX * 2;
  const boxHeight = fontSize + paddingY * 2;
  const boxX = canvasWidth - boxWidth - margin;
  const boxY = canvasHeight - boxHeight - margin;

  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.fillRect(boxX, boxY, boxWidth, boxHeight);

  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.fillText(dateLabel, boxX + paddingX, boxY + boxHeight / 2);
}

export type PreparedPhoto = { file: File; takenAt: string | null; stamped: boolean };

// Redimensiona + estampa a data + comprime (via resizeAndCompressImage).
// Usado nas fotos de comprovação de projeto.
// fallbackDate: usada só quando a foto não tem data nos metadados (informada pelo usuário ou hoje).
export async function prepareProjectPhoto(file: File, fallbackDate?: Date): Promise<PreparedPhoto> {
  const date = (await readCaptureDate(file)) ?? fallbackDate ?? null;
  const label = date ? date.toLocaleDateString('pt-BR') : null;
  let stamped = false;
  const result = await resizeAndCompressImage(file, {
    onCanvasReady: label
      ? (ctx, w, h) => {
          drawDateStamp(ctx, w, h, label);
          stamped = true;
        }
      : undefined,
  });
  return { file: result, takenAt: date ? isoDay(date) : null, stamped: stamped && result !== file };
}
