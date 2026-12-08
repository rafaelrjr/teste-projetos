'use client';

import exifr from 'exifr';
import { resizeAndCompressImage } from '@/lib/utils/image-resize';

// Tenta ler a data em que a FOTO foi tirada (não a data de hoje, quando
// está sendo enviada) a partir dos metadados EXIF do arquivo — é a mesma
// informação que o app de Fotos do celular usa. Se o arquivo não tiver
// esse metadado (ex: veio de print de tela, foi editado, ou o app da
// câmera não grava isso), a foto segue sem nenhuma marca — preferível a
// estampar uma data errada.
async function readCaptureDateLabel(file: File): Promise<string | null> {
  try {
    const exifData = await exifr.parse(file, { pick: ['DateTimeOriginal', 'CreateDate'] }).catch(() => null);
    const captureDate: unknown = exifData?.DateTimeOriginal ?? exifData?.CreateDate ?? null;
    if (!(captureDate instanceof Date) || Number.isNaN(captureDate.getTime())) return null;
    return captureDate.toLocaleDateString('pt-BR');
  } catch {
    return null;
  }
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

// Redimensiona + opcionalmente estampa a data + comprime (via
// resizeAndCompressImage). Usado nas fotos de comprovação de projeto, que
// fazem sentido ter a data de quando foram tiradas marcada na imagem.
export async function prepareProjectPhoto(file: File): Promise<File> {
  const dateLabel = await readCaptureDateLabel(file);
  return resizeAndCompressImage(file, {
    onCanvasReady: dateLabel ? (ctx, w, h) => drawDateStamp(ctx, w, h, dateLabel) : undefined,
  });
}
