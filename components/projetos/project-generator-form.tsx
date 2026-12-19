'use client';

import { useState, useRef, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { FileSearch, Loader2, AlertTriangle, Check, Plus, X, FileText } from 'lucide-react';
import {
  generateProjectDraft,
  createProjectFromDraft,
  type ProjectDraft,
  type PlanoAplicacaoItem,
} from '@/lib/actions/gerador-projeto';

export function ProjectGeneratorForm({ categoryLabels }: { categoryLabels: Record<string, string> }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [draft, setDraft] = useState<ProjectDraft | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [creating, setCreating] = useState(false);
  const [selectedItems, setSelectedItems] = useState<boolean[]>([]);

  // Arquivos acumulados manualmente — permite abrir o seletor várias vezes
  // (uma para cada pasta) em vez de exigir tudo numa única seleção.
  const [files, setFiles] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleAddFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const newFiles = Array.from(e.target.files ?? []);
    setFiles((prev) => {
      const existingKeys = new Set(prev.map((f) => `${f.name}-${f.size}`));
      const toAdd = newFiles.filter((f) => !existingKeys.has(`${f.name}-${f.size}`));
      return [...prev, ...toAdd];
    });
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function removeFile(index: number) {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  }

  function handleGenerate(formData: FormData) {
    if (files.length === 0) {
      setError('Anexe ao menos um documento (edital, termo de referência etc.) em PDF.');
      return;
    }
    setError(null);
    setDraft(null);

    files.forEach((file) => formData.append('files', file));

    startTransition(async () => {
      const result = await generateProjectDraft({}, formData);
      if (result.error) {
        setError(result.error);
        return;
      }
      setDraft(result.draft ?? null);
      setWarnings(result.warnings ?? []);
      setSelectedItems((result.draft?.plano_aplicacao ?? []).map(() => true));
    });
  }

  function toggleItem(index: number) {
    setSelectedItems((prev) => prev.map((v, i) => (i === index ? !v : v)));
  }

  function handleCreateProject() {
    if (!draft) return;
    if (!code.trim()) {
      setError('Informe um código interno para o projeto (ex: 2026-020).');
      return;
    }
    setCreating(true);
    setError(null);
    const chosenItems: PlanoAplicacaoItem[] = draft.plano_aplicacao.filter((_, i) => selectedItems[i]);
    startTransition(async () => {
      const result = await createProjectFromDraft(draft, warnings, code.trim(), new Date().getFullYear(), chosenItems);
      setCreating(false);
      if (result.error && !result.projectId) {
        setError(result.error);
        return;
      }
      if (result.projectId) router.push(`/projetos/${result.projectId}`);
    });
  }

  if (draft) {
    return (
      <div className="space-y-5">
        {warnings.length > 0 && (
          <div className="rounded-2xl border border-status-warn/30 bg-status-warn/10 p-4">
            <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-status-warn">
              <AlertTriangle size={15} />
              A IA identificou possíveis inconsistências
            </p>
            <ul className="space-y-1 text-sm text-gray-700">
              {warnings.map((w, i) => (
                <li key={i}>• {w}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="rounded-2xl border border-gray-200 bg-white p-5">
          <h2 className="mb-3 text-lg font-bold text-gray-900">{draft.titulo}</h2>
          <p className="mb-3 text-xs text-gray-400">
            Vigência estimada: {draft.data_inicio_execucao ?? 'a definir'} a {draft.data_fim_execucao ?? 'a definir'}
          </p>

          <DraftSection title="Objeto" content={draft.objeto} />
          <DraftSection title="Descrição da realidade" content={draft.descricao_realidade} />
          <DraftSection title="Justificativa" content={draft.justificativa} />
          <DraftSection title="Objetivo geral" content={draft.objetivo_geral} />
          <DraftListSection title="Objetivos específicos" items={draft.objetivos_especificos} />
          <DraftListSection title="Metas" items={draft.metas} />
          <DraftListSection title="Indicadores" items={draft.indicadores} />
          <DraftSection title="Execução e cumprimento das metas" content={draft.execucao_cumprimento_metas} />
          <DraftSection title="Aferição do cumprimento das metas" content={draft.afericao_cumprimento_metas} />
          <DraftSection title="Cronograma de desembolso" content={draft.cronograma_desembolso} />
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-5">
          <h3 className="mb-1 text-sm font-bold text-gray-900">Itens de orçamento sugeridos</h3>
          <p className="mb-3 text-xs text-gray-400">
            Desmarque o que não fizer sentido — só os marcados são criados junto com o projeto.
          </p>
          <div className="space-y-2">
            {draft.plano_aplicacao.map((item, i) => (
              <label
                key={i}
                className={`flex items-center justify-between gap-3 rounded-lg border p-2.5 text-sm ${
                  selectedItems[i] ? 'border-brand/30 bg-brand-50' : 'border-gray-200 bg-gray-50 opacity-60'
                }`}
              >
                <span className="flex items-center gap-2">
                  <input type="checkbox" checked={selectedItems[i] ?? false} onChange={() => toggleItem(i)} />
                  <span>
                    {item.item}{' '}
                    <span className="text-xs text-gray-400">
                      ({categoryLabels[item.categoria] ?? item.categoria}, qtd. {item.quantidade})
                    </span>
                  </span>
                </span>
                <span className="whitespace-nowrap text-xs text-gray-600">
                  {item.valor_unitario.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}/un
                </span>
              </label>
            ))}
            {draft.plano_aplicacao.length === 0 && (
              <p className="text-sm text-gray-400">Nenhum item sugerido.</p>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-gray-50 p-5">
          <p className="mb-3 text-sm text-gray-600">
            Revise o texto acima com atenção antes de prosseguir. Ao criar o projeto, este rascunho fica
            salvo nele — você pode editar tudo depois.
          </p>
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">Código interno do projeto</label>
              <input aria-label="Código interno do projeto"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="ex: 2026-020"
                className="rounded-md border border-gray-300 px-3 py-1.5 text-sm"
              />
            </div>
            <button
              type="button"
              onClick={handleCreateProject}
              disabled={creating}
              className="flex items-center gap-1.5 rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-50"
            >
              {creating ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
              Criar projeto com este rascunho
            </button>
            <button
              type="button"
              onClick={() => setDraft(null)}
              className="rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-600 hover:bg-white"
            >
              Gerar novamente
            </button>
          </div>
          {error && <p className="mt-2 text-sm text-status-danger">{error}</p>}
        </div>
      </div>
    );
  }

  return (
    <form action={handleGenerate} className="space-y-4 rounded-2xl border border-gray-200 bg-white p-5">
      <div>
        <label className="mb-1 block text-sm font-medium text-gray-700">
          Documentos (edital, termo de referência, lei — PDF)
        </label>

        <div className="space-y-1.5">
          {files.map((file, i) => (
            <div key={`${file.name}-${file.size}`} className="flex items-center justify-between rounded-md bg-gray-50 px-2.5 py-1.5 text-xs">
              <span className="flex items-center gap-1.5 truncate text-gray-700">
                <FileText size={13} className="shrink-0 text-gray-400" />
                {file.name}
              </span>
              <button type="button" onClick={() => removeFile(i)} className="shrink-0 text-gray-400 hover:text-status-danger">
                <X size={13} />
              </button>
            </div>
          ))}
        </div>

        <input ref={fileInputRef} type="file" accept=".pdf" multiple onChange={handleAddFiles} className="hidden" />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="mt-2 flex items-center gap-1.5 rounded-md border border-dashed border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50"
        >
          <Plus size={13} />
          Adicionar arquivo(s)
        </button>
        <p className="mt-1 text-xs text-gray-400">
          Clique quantas vezes precisar — cada clique abre o seletor de novo, então você pode escolher
          o edital numa pasta, a lei em outra, o termo de referência em outra, e assim por diante.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Valor disponível</label>
          <input aria-label="Valor disponível" name="valor_disponivel" placeholder="ex: R$ 200.000" className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Quantidade aproximada de itens</label>
          <input aria-label="Quantidade aproximada de itens" name="quantidade_aproximada" placeholder="ex: 10 equipamentos" className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm" />
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs font-medium text-gray-600">Objetivo pretendido</label>
        <input aria-label="Objetivo pretendido" name="objetivo" placeholder="ex: aquisição de equipamentos para enfermagem" className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm" />
      </div>

      <div>
        <label className="mb-1 block text-xs font-medium text-gray-600">Prioridades</label>
        <input aria-label="Prioridades" name="prioridades" placeholder="ex: segurança, conforto e atendimento" className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm" />
      </div>

      <div>
        <label className="mb-1 block text-xs font-medium text-gray-600">Público beneficiado</label>
        <input aria-label="Público beneficiado" name="publico_beneficiado" placeholder="ex: residentes da ILPI" className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm" />
      </div>

      {error && <p className="text-sm text-status-danger">{error}</p>}

      <button
        type="submit"
        disabled={isPending}
        className="flex items-center gap-1.5 rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-50"
      >
        {isPending ? <Loader2 size={15} className="animate-spin" /> : <FileSearch size={15} />}
        {isPending ? 'Gerando rascunho...' : 'Gerar rascunho com IA'}
      </button>
    </form>
  );
}

function DraftSection({ title, content }: { title: string; content: string }) {
  return (
    <div className="mb-4">
      <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-gray-500">{title}</h3>
      <p className="whitespace-pre-line text-sm text-gray-700">{content}</p>
    </div>
  );
}

function DraftListSection({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="mb-4">
      <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-gray-500">{title}</h3>
      <ul className="list-inside list-disc space-y-0.5 text-sm text-gray-700">
        {items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    </div>
  );
}
