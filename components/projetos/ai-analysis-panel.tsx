'use client';

import { useState, useTransition } from 'react';
import { FileSearch, Check, X, Loader2 } from 'lucide-react';
import { analyzeDocumentWithAI, saveSelectedRequirements, type RequirementCandidate } from '@/lib/actions/ia';
import type { ProjectDocument } from '@/lib/types/projeto';

const CATEGORY_LABEL: Record<string, string> = {
  permitido: 'Permitido',
  proibido: 'Proibido',
  obrigatorio: 'Obrigatório',
  prazo: 'Prazo',
  informativo: 'Informativo',
};

type CandidateState = RequirementCandidate & { selected: boolean };

export function AIAnalysisPanel({
  projectId,
  documents,
}: {
  projectId: string;
  documents: ProjectDocument[];
}) {
  const pdfDocuments = documents.filter((d) => d.file_name.toLowerCase().endsWith('.pdf'));
  const [selectedDocId, setSelectedDocId] = useState(pdfDocuments[0]?.id ?? '');
  const [candidates, setCandidates] = useState<CandidateState[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleAnalyze() {
    if (!selectedDocId) return;
    setError(null);
    setMessage(null);
    setCandidates(null);
    startTransition(async () => {
      const result = await analyzeDocumentWithAI(selectedDocId);
      if (result.error) {
        setError(result.error);
        return;
      }
      setCandidates((result.candidates ?? []).map((c) => ({ ...c, selected: true })));
    });
  }

  function toggleSelected(index: number) {
    setCandidates((prev) => prev?.map((c, i) => (i === index ? { ...c, selected: !c.selected } : c)) ?? null);
  }

  function updateDescription(index: number, description: string) {
    setCandidates((prev) => prev?.map((c, i) => (i === index ? { ...c, description } : c)) ?? null);
  }

  function handleSave() {
    if (!candidates) return;
    const selected = candidates.filter((c) => c.selected).map(({ selected: _s, ...rest }) => rest);
    startTransition(async () => {
      const result = await saveSelectedRequirements(projectId, selectedDocId, selected);
      if (result.error) {
        setError(result.error);
      } else {
        setMessage(result.message ?? null);
        setCandidates(null);
      }
    });
  }

  if (pdfDocuments.length === 0) {
    return (
      <p className="text-sm text-gray-400">
        Anexe um documento em PDF (edital, termo de fomento etc.) na seção acima para poder usar a
        análise por IA.
      </p>
    );
  }

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <select
          value={selectedDocId}
          onChange={(e) => setSelectedDocId(e.target.value)}
          className="rounded-md border border-gray-300 px-2 py-1.5 text-sm"
        >
          {pdfDocuments.map((doc) => (
            <option key={doc.id} value={doc.id}>
              {doc.file_name}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={handleAnalyze}
          disabled={isPending}
          className="flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-50"
        >
          {isPending ? <Loader2 size={14} className="animate-spin" /> : <FileSearch size={14} />}
          Analisar com IA
        </button>
      </div>

      <p className="mb-3 text-xs text-gray-400">
        A IA sugere requisitos com base no documento selecionado. Nada é salvo automaticamente — revise,
        edite se necessário e escolha o que deseja manter.
      </p>

      {error && <p className="mb-3 text-sm text-status-danger">{error}</p>}
      {message && <p className="mb-3 text-sm text-status-ok">{message}</p>}

      {candidates && (
        <div className="space-y-2">
          {candidates.length === 0 && (
            <p className="text-sm text-gray-400">
              Nenhuma regra de conformidade identificada neste documento.
            </p>
          )}
          {candidates.map((c, i) => (
            <div
              key={i}
              className={`flex items-start gap-3 rounded-lg border p-3 text-sm ${
                c.selected ? 'border-brand/30 bg-brand-50' : 'border-gray-200 bg-gray-50 opacity-60'
              }`}
            >
              <button
                type="button"
                onClick={() => toggleSelected(i)}
                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                  c.selected ? 'border-brand bg-brand text-white' : 'border-gray-300 bg-white'
                }`}
                title={c.selected ? 'Remover da seleção' : 'Incluir na seleção'}
              >
                {c.selected && <Check size={12} />}
              </button>
              <div className="flex-1">
                <input
                  value={c.description}
                  onChange={(e) => updateDescription(i, e.target.value)}
                  className="w-full bg-transparent text-sm text-gray-800 focus:outline-none"
                />
                <div className="mt-1 flex items-center gap-2 text-xs text-gray-400">
                  <span className="rounded-full bg-white px-2 py-0.5 font-medium">
                    {CATEGORY_LABEL[c.category] ?? c.category}
                  </span>
                  {c.source_reference && <span>Fonte: {c.source_reference}</span>}
                </div>
              </div>
            </div>
          ))}

          {candidates.length > 0 && (
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={handleSave}
                disabled={isPending || candidates.every((c) => !c.selected)}
                className="rounded-md bg-brand px-4 py-1.5 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-50"
              >
                Salvar selecionados
              </button>
              <button
                type="button"
                onClick={() => setCandidates(null)}
                className="flex items-center gap-1 rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-50"
              >
                <X size={14} />
                Descartar
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
