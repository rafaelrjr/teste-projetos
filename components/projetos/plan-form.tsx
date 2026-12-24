'use client';

import { useActionState, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { savePlan, suggestPlanText, type PlanFormState } from '@/lib/actions/plano';
import type { Project } from '@/lib/types/projeto';

type FieldDef = { name: string; label: string; hint: string; rows?: number };

const FIELDS: FieldDef[] = [
  { name: 'introduction', label: 'Introdução', hint: 'Apresentação da instituição e do projeto em 1 ou 2 parágrafos. Abre a versão impressa para captação de recursos.', rows: 5 },
  { name: 'object', label: 'Objeto', hint: 'O que será feito, de forma específica, e a finalidade. É o primeiro campo de todos os portais.', rows: 4 },
  { name: 'justification', label: 'Justificativa / realidade a modificar', hint: 'O problema ou a necessidade, o território e quem é afetado. Mostre por que o projeto resolve.', rows: 6 },
  { name: 'general_objective', label: 'Objetivo geral', hint: 'Uma frase com o propósito central, começando com um verbo no infinitivo.', rows: 2 },
  { name: 'specific_objectives', label: 'Objetivos específicos', hint: 'De 3 a 5 mudanças ou entregas, uma por linha.', rows: 5 },
  { name: 'target_audience', label: 'Público-alvo', hint: 'Quem é beneficiado e como é selecionado.', rows: 3 },
  { name: 'execution_location', label: 'Local de execução', hint: 'Endereço, bairro, município e UF.', rows: 2 },
  { name: 'expected_results', label: 'Resultados esperados', hint: 'Benefícios sociais e/ou econômicos, de preferência mensuráveis.', rows: 4 },
  { name: 'monitoring_methods', label: 'Monitoramento e avaliação', hint: 'Como o cumprimento das metas será comprovado: listas de presença, fotos, notas fiscais, relatórios.', rows: 3 },
  { name: 'technical_capacity', label: 'Capacidade técnica e operacional', hint: 'Experiência, estrutura e equipe da instituição. O SIGEF pede o relatório de atividades dos últimos 36 meses.', rows: 4 },
  { name: 'counterpart_description', label: 'Contrapartida (bens e serviços)', hint: 'Só se houver. Descreva o que a instituição oferece, com valor estimado.', rows: 3 },
  { name: 'other_information', label: 'Demais informações pertinentes', hint: 'Previsão de receitas, doação de bens, inscrição no CMDCA (FIA) e o que mais o edital pedir.', rows: 3 },
];

export function PlanForm({ project, readOnly }: { project: Project; readOnly: boolean }) {
  const [state, action, pending] = useActionState<PlanFormState, FormData>(savePlan, {});
  const refs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  async function suggest(name: string) {
    const el = refs.current[name];
    if (!el || busy) return;
    setBusy(name);
    setAiError(null);
    const r = await suggestPlanText({ projectId: project.id, field: name, currentText: el.value.trim() });
    setBusy(null);
    if (r.error || !r.text) setAiError(r.error ?? 'A IA não devolveu texto.');
    else el.value = r.text;
  }

  const value = (name: string) => ((project as unknown as Record<string, string | null | undefined>)[name] ?? '') as string;

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="project_id" value={project.id} />
      {FIELDS.map((f) => (
        <div key={f.name}>
          <div className="mb-1 flex items-center justify-between gap-2">
            <label htmlFor={`plan-${f.name}`} className="text-sm font-medium text-gray-700">{f.label}</label>
            {!readOnly && (
              <button
                type="button"
                onClick={() => suggest(f.name)}
                disabled={busy !== null}
                className="flex items-center gap-1 rounded-md border border-gray-300 px-2 py-1 text-xs text-gray-600 hover:bg-gray-50 disabled:opacity-50"
                title="A IA escreve ou melhora o texto usando só os dados do projeto. Revise antes de salvar."
              >
                <Sparkles size={12} /> {busy === f.name ? 'Escrevendo...' : 'Sugerir com IA'}
              </button>
            )}
          </div>
          <textarea
            id={`plan-${f.name}`}
            name={f.name}
            ref={(el) => {
              refs.current[f.name] = el;
            }}
            rows={f.rows ?? 3}
            readOnly={readOnly}
            defaultValue={value(f.name)}
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-brand focus:outline-none read-only:bg-gray-50"
          />
          <p className="mt-1 text-xs text-gray-500">{f.hint}</p>
          {f.name === 'target_audience' && (
            <div className="mt-2 max-w-xs">
              <label htmlFor="plan-benef" className="mb-1 block text-sm font-medium text-gray-700">Beneficiários previstos</label>
              <input
                id="plan-benef"
                name="beneficiaries_planned"
                inputMode="numeric"
                readOnly={readOnly}
                defaultValue={project.beneficiaries_planned ?? ''}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-brand focus:outline-none read-only:bg-gray-50"
              />
              <p className="mt-1 text-xs text-gray-500">Número de pessoas atendidas previsto no projeto.</p>
            </div>
          )}
        </div>
      ))}

      {aiError && <p className="text-sm text-status-danger">{aiError}</p>}
      {state.error && <p className="text-sm text-status-danger">{state.error}</p>}
      {state.message && <p className="text-sm text-status-ok">{state.message}</p>}
      {!readOnly && (
        <button type="submit" disabled={pending} className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-50">
          {pending ? 'Salvando...' : 'Salvar plano de trabalho'}
        </button>
      )}
    </form>
  );
}
