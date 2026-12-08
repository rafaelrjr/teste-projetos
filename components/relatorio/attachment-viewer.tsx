'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useReportProgress } from './report-progress';

// PDFs muito longos (editais, termos com dezenas de páginas) travariam o
// navegador se todas as páginas fossem desenhadas no relatório — mostra as
// primeiras e avisa quantas ficaram de fora.
const MAX_PDF_PAGES = 15;
// Largura (em pixels) em que cada página do PDF é desenhada: boa nitidez para impressão em A4.
const PDF_RENDER_WIDTH_PX = 1240;
// Se algum arquivo travar, libera a impressão depois desse tempo em vez de deixar o botão bloqueado para sempre.
const LOAD_TIMEOUT_MS = 120_000;

type Props = {
  url: string;
  fileName: string;
  kind: 'image' | 'pdf';
  label?: string;
  // Para fotos em grade: classes da imagem e legenda própria do chamador.
  imgClassName?: string;
  showCaption?: boolean;
};

const DEFAULT_IMG_CLASS = 'mx-auto max-h-[235mm] w-auto max-w-full border border-gray-200 object-contain';

export function AttachmentViewer({ url, fileName, kind, label, imgClassName, showCaption = true }: Props) {
  const { markDone } = useReportProgress();
  const finishedRef = useRef(false);
  const finish = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    markDone();
  }, [markDone]);

  const [pages, setPages] = useState<string[]>([]);
  const [totalPages, setTotalPages] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  // Trava de segurança contra arquivos que nunca terminam de carregar.
  useEffect(() => {
    const timer = setTimeout(finish, LOAD_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [finish]);

  // Imagem: a página já vem do servidor com a <img>, então ela pode terminar
  // de carregar ANTES do React "assumir" a página — nesse caso o evento
  // onLoad se perde. Por isso confere aqui se já está pronta.
  useEffect(() => {
    if (kind !== 'image') return;
    const el = imgRef.current;
    if (el && el.complete) {
      if (el.naturalWidth > 0) finish();
      else {
        setError('Não foi possível carregar esta imagem.');
        finish();
      }
    }
  }, [kind, finish]);

  // PDF: desenha cada página como imagem (via pdf.js, direto no navegador).
  useEffect(() => {
    if (kind !== 'pdf') return;
    let cancelled = false;

    (async () => {
      try {
        // Import dinâmico: a biblioteca é pesada e só roda no navegador, quando há PDF para mostrar.
        const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          'pdfjs-dist/legacy/build/pdf.worker.min.mjs',
          import.meta.url
        ).toString();

        const pdf = await pdfjs.getDocument({ url }).promise;
        if (cancelled) {
          await pdf.destroy();
          return;
        }
        setTotalPages(pdf.numPages);

        const limit = Math.min(pdf.numPages, MAX_PDF_PAGES);
        for (let n = 1; n <= limit; n++) {
          if (cancelled) break;
          const page = await pdf.getPage(n);
          const baseViewport = page.getViewport({ scale: 1 });
          const scale = Math.min(3, PDF_RENDER_WIDTH_PX / baseViewport.width);
          const viewport = page.getViewport({ scale });

          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);

          await page.render({ canvas, viewport, background: '#ffffff' }).promise;
          const dataUrl = canvas.toDataURL('image/jpeg', 0.85);

          // Libera a memória do desenho logo após guardar a imagem da página.
          canvas.width = 0;
          canvas.height = 0;
          page.cleanup();

          if (!cancelled) setPages((prev) => [...prev, dataUrl]);
        }
        await pdf.destroy();
      } catch (err) {
        console.error('Erro ao exibir PDF no relatório:', fileName, err);
        if (!cancelled) setError('Não foi possível exibir este PDF no relatório.');
      } finally {
        if (!cancelled) finish();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [kind, url, fileName, finish]);

  const caption = (suffix?: string) => (
    <figcaption className="mt-1 text-center text-[11px] text-gray-500">
      {label ? `${label} — ` : ''}
      {fileName}
      {suffix ? ` — ${suffix}` : ''}
    </figcaption>
  );

  if (kind === 'image') {
    return (
      <figure className="mb-4 break-inside-avoid">
        {error ? (
          <p className="text-xs text-status-danger">
            {fileName}: {error}
          </p>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            ref={imgRef}
            src={url}
            alt={fileName}
            className={imgClassName ?? DEFAULT_IMG_CLASS}
            onLoad={finish}
            onError={() => {
              setError('Não foi possível carregar esta imagem.');
              finish();
            }}
          />
        )}
        {showCaption && !error && caption()}
      </figure>
    );
  }

  return (
    <div className="mb-4">
      {error && (
        <p className="text-xs text-status-danger">
          {label ? `${label}: ` : ''}
          {fileName} — {error}
        </p>
      )}
      {!error && pages.length === 0 && (
        <p className="text-xs text-gray-400 print:hidden">Carregando {fileName}...</p>
      )}
      {pages.map((src, i) => (
        <figure key={i} className="mb-4 break-inside-avoid">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={`${fileName} — página ${i + 1}`} className={DEFAULT_IMG_CLASS} />
          {caption(totalPages > 1 ? `página ${i + 1} de ${totalPages}` : undefined)}
        </figure>
      ))}
      {totalPages > MAX_PDF_PAGES && (
        <p className="text-xs text-gray-500">
          Exibidas as {MAX_PDF_PAGES} primeiras de {totalPages} páginas de {fileName}. O arquivo completo está anexado
          ao projeto.
        </p>
      )}
    </div>
  );
}
