'use client';

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

// Controla quantos anexos (fotos, páginas de PDF, imagens) do relatório já
// terminaram de carregar. O botão "Imprimir / Salvar PDF" fica travado até
// todos terminarem — senão o PDF sairia com imagens faltando. A página do
// relatório sabe de antemão quantos anexos vai exibir (`expected`).
type ReportProgress = { expected: number; finished: number; markDone: () => void };

const ReportProgressContext = createContext<ReportProgress>({ expected: 0, finished: 0, markDone: () => {} });

export function ReportProgressProvider({ expected, children }: { expected: number; children: ReactNode }) {
  const [finished, setFinished] = useState(0);
  const markDone = useCallback(() => setFinished((f) => f + 1), []);
  const value = useMemo(() => ({ expected, finished, markDone }), [expected, finished, markDone]);
  return <ReportProgressContext.Provider value={value}>{children}</ReportProgressContext.Provider>;
}

export function useReportProgress() {
  return useContext(ReportProgressContext);
}
