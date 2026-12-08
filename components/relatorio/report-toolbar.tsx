'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Printer, Loader2, SlidersHorizontal } from 'lucide-react';
import { useReportProgress } from './report-progress';
import { REPORT_SECTIONS, type ReportMode, type ReportSectionKey } from '@/lib/utils/report-sections';

export function ReportToolbar({
  projectId,
  selectedSections,
  mode,
}: {
  projectId: string;
  selectedSections: ReportSectionKey[];
  mode: ReportMode;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const { expected, finished } = useReportProgress();
  const [panelOpen, setPanelOpen] = useState(false);
  const [draftMode, setDraftMode] = useState<ReportMode>(mode);
  const [draftSections, setDraftSections] = useState<ReportSectionKey[]>(selectedSections);

  const loading = finished < expected;
  const allDraftSelected = draftSections.length === REPORT_SECTIONS.length;
  const changed =
    draftMode !== mode ||
    draftSections.length !== selectedSections.length ||
    draftSections.some((k) => !selectedSections.includes(k));

  function toggleSection(key: ReportSectionKey) {
    setDraftSections((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  }

  function toggleAll() {
    setDraftSections(allDraftSelected ? [] : REPORT_SECTIONS.map((s) => s.key));
  }

  function applyOptions() {
    if (draftSections.length === 0) return;
    const params = new URLSearchParams({ modo: draftMode, secoes: draftSections.join(',') });
    startTransition(() => {
      router.replace(`/relatorio/${projectId}?${params.toString()}`);
    });
  }

  return (
    <div className="sticky top-0 z-10 border-b border-gray-200 bg-white print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-3">
        <Link
          href={`/projetos/${projectId}`}
          className="flex items-center gap-1.5 text-sm text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft size={16} />
          Voltar ao projeto
        </Link>

        <p className="text-sm font-medium text-gray-500">
          Relatório {mode === 'completo' ? 'completo' : 'resumido'}
        </p>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPanelOpen((o) => !o)}
            className="flex items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            <SlidersHorizontal size={15} />
            Seções e formato
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={loading}
            className="flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-60"
          >
            {loading ? <Loader2 size={16} className="animate-spin" /> : <Printer size={16} />}
            {loading ? `Carregando anexos ${finished} de ${expected}...` : 'Imprimir / Salvar PDF'}
          </button>
        </div>
      </div>

      {panelOpen && (
        <div className="border-t border-gray-100 bg-gray-50 px-6 py-4">
          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase text-gray-500">Formato</p>
              <label className="mb-2 flex cursor-pointer items-start gap-2 text-sm text-gray-700">
                <input
                  type="radio"
                  name="report-mode"
                  checked={draftMode === 'resumido'}
                  onChange={() => setDraftMode('resumido')}
                  className="mt-1"
                />
                <span>
                  <span className="font-medium">Resumido</span> — os PDFs e demais documentos aparecem apenas
                  listados; as fotos aparecem em miniatura. Abre rápido e usa pouca internet.
                </span>
              </label>
              <label className="flex cursor-pointer items-start gap-2 text-sm text-gray-700">
                <input
                  type="radio"
                  name="report-mode"
                  checked={draftMode === 'completo'}
                  onChange={() => setDraftMode('completo')}
                  className="mt-1"
                />
                <span>
                  <span className="font-medium">Completo</span> — as imagens e as páginas dos PDFs aparecem dentro
                  do relatório, cada nota fiscal seguida do seu comprovante de pagamento. Demora mais para abrir e
                  usa mais internet.
                </span>
              </label>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-semibold uppercase text-gray-500">Seções do relatório</p>
                <button type="button" onClick={toggleAll} className="text-xs text-brand underline">
                  {allDraftSelected ? 'Desmarcar todas' : 'Marcar todas'}
                </button>
              </div>
              <div className="space-y-1">
                {REPORT_SECTIONS.map((section) => (
                  <label key={section.key} className="flex cursor-pointer items-center gap-2 text-sm text-gray-700">
                    <input
                      type="checkbox"
                      checked={draftSections.includes(section.key)}
                      onChange={() => toggleSection(section.key)}
                      className="h-4 w-4"
                    />
                    {section.label}
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-4 flex items-center gap-3">
            <button
              type="button"
              onClick={applyOptions}
              disabled={!changed || draftSections.length === 0 || isPending}
              className="flex items-center gap-1.5 rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-50"
            >
              {isPending && <Loader2 size={14} className="animate-spin" />}
              {isPending ? 'Atualizando...' : 'Atualizar relatório'}
            </button>
            {draftSections.length === 0 && (
              <span className="text-xs text-status-danger">Marque ao menos uma seção.</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
