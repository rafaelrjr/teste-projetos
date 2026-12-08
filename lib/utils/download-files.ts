'use client';

export type DownloadableFile = { url: string; fileName: string };

export function downloadBlob(blob: Blob, fileName: string) {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  // Dá um tempo para o navegador iniciar o download antes de liberar o arquivo da memória.
  setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
}

async function fetchAsBlob(url: string): Promise<Blob> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.blob();
}

// Baixa os arquivos (3 por vez) e entrega tudo num único .zip — navegadores
// bloqueiam vários downloads disparados em sequência, e um .zip é o jeito
// de fazer o "baixar tudo de uma vez". Se só uma foto for escolhida, ela é
// baixada direto, sem .zip. Fotos que falharem são puladas e devolvidas em
// `failed`, para o restante não se perder por causa de uma só.
export async function downloadFilesAsZip(
  files: DownloadableFile[],
  zipName: string,
  onProgress?: (done: number, total: number) => void
): Promise<{ failed: string[] }> {
  if (files.length === 0) return { failed: [] };

  const failed: string[] = [];
  let done = 0;
  onProgress?.(0, files.length);

  if (files.length === 1) {
    try {
      downloadBlob(await fetchAsBlob(files[0].url), files[0].fileName);
    } catch {
      failed.push(files[0].fileName);
    }
    onProgress?.(1, 1);
    return { failed };
  }

  // Import dinâmico: a biblioteca de .zip só é carregada quando alguém de fato baixa fotos.
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();

  let nextIndex = 0;
  async function worker() {
    while (nextIndex < files.length) {
      const file = files[nextIndex++];
      try {
        zip.file(file.fileName, await fetchAsBlob(file.url));
      } catch {
        failed.push(file.fileName);
      }
      done++;
      onProgress?.(done, files.length);
    }
  }
  await Promise.all([worker(), worker(), worker()]);

  if (failed.length === files.length) return { failed };

  // STORE = sem compressão: fotos JPEG já são comprimidas, então comprimir de novo só deixaria mais lento.
  const content = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
  downloadBlob(content, zipName);
  return { failed };
}
