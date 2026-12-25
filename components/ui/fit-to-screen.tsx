'use client';

import { useEffect, useRef } from 'react';

// Documentos para imprimir (relatórios, prestação de contas, proposta) são desenhados na largura
// de uma folha A4. No celular em pé eles passavam da tela e não dava para ver o resto. Aqui cada
// "folha" é reduzida para caber na largura da tela, como a prévia de um PDF; com dois dedos a
// pessoa aproxima o que quiser. Na impressão tudo volta ao tamanho normal.
const SHEET = '.mx-auto.bg-white[class*="max-w-"]';
const SHEET_MIN_WIDTH = 768; // largura de referência da folha, em px

export function FitToScreen({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;

    function reset() {
      root!.querySelectorAll<HTMLElement>(SHEET).forEach((el) => {
        el.style.zoom = '';
        el.style.minWidth = '';
      });
    }

    function apply() {
      reset();
      const vw = document.documentElement.clientWidth;
      if (vw >= SHEET_MIN_WIDTH + 24) return; // computador/tablet deitado: tamanho normal
      root!.querySelectorAll<HTMLElement>(SHEET).forEach((el) => {
        el.style.minWidth = `${SHEET_MIN_WIDTH}px`;
        const natural = Math.max(SHEET_MIN_WIDTH, el.scrollWidth);
        el.style.zoom = String(Math.min(1, vw / natural));
      });
    }

    apply();
    // Imagens e anexos carregam depois e podem alargar a folha.
    const t = window.setTimeout(apply, 800);
    window.addEventListener('resize', apply);
    window.addEventListener('beforeprint', reset);
    window.addEventListener('afterprint', apply);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('resize', apply);
      window.removeEventListener('beforeprint', reset);
      window.removeEventListener('afterprint', apply);
    };
  }, []);

  return (
    <div ref={ref}>
      <style>{'@media print{.mx-auto.bg-white[class*="max-w-"]{zoom:1 !important;min-width:0 !important}}'}</style>
      {children}
    </div>
  );
}
