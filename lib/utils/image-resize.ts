'use client';

// A Vercel recusa (erro 413), antes mesmo do código da aplicação rodar,
// qualquer envio de Server Action cujo corpo passe de ~4.5MB — esse limite
// é da hospedagem, não do Next.js, e não dá pra configurar/aumentar. Fotos
// de celular hoje em dia rotineiramente passam disso (câmeras de 12+MP
// tiram fotos de 4 a 10MB). Por isso, toda imagem enviada ao sistema passa
// por aqui antes de subir: redimensiona para um tamanho generoso o
// bastante pra qualquer uso (tela, relatório, etiqueta, impressão) e
// comprime, com folga bem abaixo desse limite.
const DEFAULT_MAX_DIMENSION = 2000; // px no lado maior
const DEFAULT_TARGET_MAX_BYTES = 3 * 1024 * 1024; // 3MB — folga confortável abaixo do limite de 4.5MB da Vercel

type ResizeOptions = {
  maxDimension?: number;
  targetMaxBytes?: number;
  // Chamado com o canvas já desenhado, antes da compressão — usado pra
  // sobrepor algo na imagem (ex: estampa de data) antes de gerar o arquivo
  // final. Opcional.
  onCanvasReady?: (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
};

// Redimensiona (se necessário) + comprime uma imagem, reduzindo a
// qualidade em etapas até caber com folga no limite de envio. Se qualquer
// parte do processo falhar (formato não suportado pelo navegador etc.) ou
// não for uma imagem, devolve o arquivo original sem alterar — nunca pode
// impedir o envio do arquivo por causa de um erro aqui.
export async function resizeAndCompressImage(file: File, options: ResizeOptions = {}): Promise<File> {
  if (!file.type.startsWith('image/')) return file;

  const maxDimension = options.maxDimension ?? DEFAULT_MAX_DIMENSION;
  const targetMaxBytes = options.targetMaxBytes ?? DEFAULT_TARGET_MAX_BYTES;

  try {
    const imageBitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxDimension / Math.max(imageBitmap.width, imageBitmap.height));
    const targetWidth = Math.round(imageBitmap.width * scale);
    const targetHeight = Math.round(imageBitmap.height * scale);

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    ctx.drawImage(imageBitmap, 0, 0, targetWidth, targetHeight);
    options.onCanvasReady?.(ctx, targetWidth, targetHeight);

    // Baixa a qualidade em etapas até o arquivo ficar com folga confortável
    // abaixo do limite — cobre até fotos muito grandes ou muito detalhadas.
    const qualitySteps = [0.85, 0.7, 0.55, 0.4];
    let finalBlob: Blob | null = null;
    for (const quality of qualitySteps) {
      const blob: Blob | null = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
      if (!blob) continue;
      finalBlob = blob;
      if (blob.size <= targetMaxBytes) break;
    }

    if (!finalBlob) return file;
    // Se mesmo na menor qualidade ainda ficou maior que o arquivo original
    // (raro, mas pode acontecer com imagens já bem comprimidas), fica com
    // o original em vez de piorar o resultado.
    // (Exceto quando há estampa a desenhar: aí o resultado novo é sempre o que vale.)
    if (!options.onCanvasReady && finalBlob.size >= file.size) return file;

    return new File([finalBlob], file.name, { type: 'image/jpeg' });
  } catch {
    return file;
  }
}
