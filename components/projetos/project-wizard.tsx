'use client';

import { useState, useTransition } from 'react';
import { useEscape } from '@/lib/hooks/use-escape';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Plus, FileSearch, LifeBuoy, FileText } from 'lucide-react';
import { createProject } from '@/lib/actions/projetos';
import { WizardModal, HelpField } from '@/components/ui/wizard-modal';
import { CurrencyInput } from '@/components/ui/currency-input';
import { PROJECT_HELP, type ProjectHelpKey } from '@/lib/help/project-fields';

type Lookup = { id: string; name: string };
type Option = { value: string; label: string };

type Values = {
  code: string;
  year: string;
  title: string;
  object: string;
  funding_source_id: string;
  status_id: string;
  parliamentary_amendment_number: string;
  granting_partner: string;
  term_type: string;
  term_number: string;
  edital_number: string;
  tr_number: string;
  signature_date: string;
  start_date: string;
  end_date: string;
  approved_value: string;
  counterpart_value: string;
  notes: string;
  justification: string;
  general_objective: string;
  target_audience: string;
};

const input = 'w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-brand focus:outline-none';
const STEP_TITLES = ['Identificação', 'Sobre o projeto', 'Documento de formalização', 'Prazos', 'Valores', 'Plano de trabalho', 'Conferir e criar'];

// Botão "Novo projeto": pergunta se a pessoa quer ajuda. Com ajuda abre o
// assistente; sem ajuda leva ao formulário completo.
export function NewProjectLauncher({
  fundingSources,
  statuses,
  termTypeOptions,
  autoOpen = false,
}: {
  fundingSources: Lookup[];
  statuses: Lookup[];
  termTypeOptions: Option[];
  autoOpen?: boolean;
}) {
  const [mode, setMode] = useState<'closed' | 'ask' | 'wizard'>(autoOpen ? 'ask' : 'closed');
  useEscape(mode === 'ask', () => setMode('closed'));

  return (
    <>
      <Link
        href="/projetos/gerar"
        className="flex items-center gap-1.5 rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
      >
        <FileSearch size={16} />
        Gerar com IA
      </Link>
      <button
        type="button"
        onClick={() => setMode('ask')}
        className="flex items-center gap-1.5 rounded-md bg-brand px-3 py-2 text-sm font-medium text-white hover:bg-brand-dark"
      >
        <Plus size={16} />
        Novo projeto
      </button>

      {mode === 'ask' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-semibold text-gray-900">Cadastrar novo projeto</h2>
            <p className="mt-1 text-sm text-gray-600">Quer ajuda para preencher? Eu explico cada campo, passo a passo.</p>
            <div className="mt-4 space-y-2">
              <button
                type="button"
                onClick={() => setMode('wizard')}
                className="flex w-full items-start gap-3 rounded-lg border border-brand bg-brand-50 p-3 text-left hover:bg-blue-100"
              >
                <LifeBuoy size={20} className="mt-0.5 shrink-0 text-brand" />
                <span>
                  <span className="block text-sm font-semibold text-gray-900">Sim, quero ajuda</span>
                  <span className="block text-xs text-gray-600">Perguntas curtas, uma etapa por vez. Indicado para quem está começando.</span>
                </span>
              </button>
              <Link
                href="/projetos/novo"
                className="flex w-full items-start gap-3 rounded-lg border border-gray-200 p-3 text-left hover:bg-gray-50"
              >
                <FileText size={20} className="mt-0.5 shrink-0 text-gray-500" />
                <span>
                  <span className="block text-sm font-semibold text-gray-900">Não, abrir o formulário completo</span>
                  <span className="block text-xs text-gray-600">Todos os campos em uma só tela.</span>
                </span>
              </Link>
            </div>
            <button type="button" onClick={() => setMode('closed')} className="mt-4 w-full text-center text-sm text-gray-500 hover:text-gray-700">
              Cancelar
            </button>
          </div>
        </div>
      )}

      {mode === 'wizard' && (
        <ProjectWizard
          fundingSources={fundingSources}
          statuses={statuses}
          termTypeOptions={termTypeOptions}
          onClose={() => setMode('closed')}
        />
      )}
    </>
  );
}

function ProjectWizard({
  fundingSources,
  statuses,
  termTypeOptions,
  onClose,
}: {
  fundingSources: Lookup[];
  statuses: Lookup[];
  termTypeOptions: Option[];
  onClose: () => void;
}) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [v, setV] = useState<Values>({
    code: '',
    year: String(new Date().getFullYear()),
    title: '',
    object: '',
    funding_source_id: '',
    status_id: '',
    parliamentary_amendment_number: '',
    granting_partner: '',
    term_type: '',
    term_number: '',
    edital_number: '',
    tr_number: '',
    signature_date: '',
    start_date: '',
    end_date: '',
    approved_value: '',
    counterpart_value: '',
    notes: '',
    justification: '',
    general_objective: '',
    target_audience: '',
  });

  const set = (k: keyof Values) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setV((prev) => ({ ...prev, [k]: e.target.value }));
  const h = (k: ProjectHelpKey) => PROJECT_HELP[k];
  const isEmenda = /emenda/i.test(fundingSources.find((f) => f.id === v.funding_source_id)?.name ?? '');
  const total = STEP_TITLES.length;

  function validate(s: number): string | null {
    if (s === 0) {
      if (!v.code.trim()) return 'Informe o código interno do projeto.';
      if (!v.title.trim()) return 'Informe o título do projeto.';
      if (!/^\d{4}$/.test(v.year)) return 'Informe o ano com 4 números.';
    }
    if (s === 3 && v.start_date && v.end_date && v.end_date < v.start_date) {
      return 'O fim da vigência não pode ser antes do início.';
    }
    if (s === 4 && v.approved_value === '') return 'Informe o valor aprovado (se ainda não souber, digite 0).';
    return null;
  }

  function next() {
    const msg = validate(step);
    setError(msg);
    if (!msg) setStep((s) => Math.min(s + 1, total - 1));
  }

  function back() {
    setError(null);
    setStep((s) => Math.max(s - 1, 0));
  }

  function submit() {
    for (let s = 0; s < total - 1; s++) {
      const msg = validate(s);
      if (msg) {
        setStep(s);
        setError(msg);
        return;
      }
    }
    const fd = new FormData();
    (Object.keys(v) as (keyof Values)[]).forEach((k) => {
      if (k === 'parliamentary_amendment_number' && !isEmenda) return;
      fd.set(k, k === 'approved_value' && v[k] === '' ? '0' : v[k]);
    });
    setError(null);
    startTransition(async () => {
      const res = await createProject({}, fd);
      if (res.projectId) {
        onClose();
        router.push(`/projetos/${res.projectId}`);
        return;
      }
      const fieldError = res.errors && Object.values(res.errors)[0]?.[0];
      setError(res.message ?? fieldError ?? 'Não foi possível criar o projeto. Confira os dados.');
    });
  }

  const money = (raw: string) =>
    raw === '' ? '' : Number(raw).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const date = (d: string) => (d ? d.split('-').reverse().join('/') : '');
  const summary: [string, string][] = [
    ['Código', v.code],
    ['Ano', v.year],
    ['Título', v.title],
    ['Objeto', v.object],
    ['Fonte de recurso', fundingSources.find((f) => f.id === v.funding_source_id)?.name ?? ''],
    ['Status', statuses.find((s) => s.id === v.status_id)?.name ?? ''],
    ['Concedente', v.granting_partner],
    ['Termo', [termTypeOptions.find((t) => t.value === v.term_type)?.label, v.term_number].filter(Boolean).join(' ')],
    ['Edital / TR', [v.edital_number, v.tr_number].filter(Boolean).join(' / ')],
    ['Vigência', v.start_date || v.end_date ? `${date(v.start_date) || '?'} a ${date(v.end_date) || '?'}` : ''],
    ['Valor aprovado', money(v.approved_value)],
    ['Contrapartida', money(v.counterpart_value)],
    ['Justificativa', v.justification],
    ['Objetivo geral', v.general_objective],
    ['Público-alvo', v.target_audience],
  ];

  return (
    <WizardModal
      title={STEP_TITLES[step]}
      step={step}
      totalSteps={total}
      onClose={pending ? undefined : onClose}
      closeLabel="Cancelar cadastro"
      footer={
        <>
          <button
            type="button"
            onClick={step === 0 ? onClose : back}
            disabled={pending}
            className="text-sm font-medium text-gray-600 hover:text-gray-800"
          >
            {step === 0 ? 'Cancelar' : 'Voltar'}
          </button>
          {step < total - 1 ? (
            <button type="button" onClick={next} className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark">
              Continuar
            </button>
          ) : (
            <button
              type="button"
              onClick={submit}
              disabled={pending}
              className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-50"
            >
              {pending ? 'Criando...' : 'Criar projeto'}
            </button>
          )}
        </>
      }
    >
      <div
        className="space-y-4"
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'TEXTAREA') {
            e.preventDefault();
            if (step < total - 1) next();
          }
        }}
      >
        {step === 0 && (
          <>
            <p className="text-sm text-gray-600">Vamos começar pelo básico: como você quer chamar e encontrar este projeto.</p>
            <HelpField label={h('code').label} hint={h('code').hint} example={h('code').example}>
              <input value={v.code} onChange={set('code')} className={input} autoFocus />
            </HelpField>
            <HelpField label={h('year').label} hint={h('year').hint}>
              <input value={v.year} onChange={set('year')} inputMode="numeric" maxLength={4} className={input} />
            </HelpField>
            <HelpField label={h('title').label} hint={h('title').hint} example={h('title').example}>
              <input value={v.title} onChange={set('title')} className={input} />
            </HelpField>
          </>
        )}

        {step === 1 && (
          <>
            <HelpField label={h('object').label} optional hint={h('object').hint} example={h('object').example}>
              <textarea value={v.object} onChange={set('object')} rows={3} className={input} />
            </HelpField>
            <HelpField label={h('funding_source_id').label} optional hint={h('funding_source_id').hint} example={h('funding_source_id').example}>
              <select value={v.funding_source_id} onChange={set('funding_source_id')} className={input}>
                <option value="">Selecione...</option>
                {fundingSources.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </HelpField>
            {isEmenda && (
              <HelpField
                label={h('parliamentary_amendment_number').label}
                optional
                hint={h('parliamentary_amendment_number').hint}
                example={h('parliamentary_amendment_number').example}
              >
                <input value={v.parliamentary_amendment_number} onChange={set('parliamentary_amendment_number')} className={input} />
              </HelpField>
            )}
            <HelpField label={h('status_id').label} optional hint={h('status_id').hint} example={h('status_id').example}>
              <select value={v.status_id} onChange={set('status_id')} className={input}>
                <option value="">Selecione...</option>
                {statuses.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </HelpField>
            <HelpField label={h('granting_partner').label} optional hint={h('granting_partner').hint} example={h('granting_partner').example}>
              <input value={v.granting_partner} onChange={set('granting_partner')} className={input} />
            </HelpField>
          </>
        )}

        {step === 2 && (
          <>
            <p className="text-sm text-gray-600">Dados do termo, convênio ou contrato. Se ainda não tiver, pode deixar em branco e completar depois em Editar.</p>
            <HelpField label={h('term_type').label} optional hint={h('term_type').hint} example={h('term_type').example}>
              <select value={v.term_type} onChange={set('term_type')} className={input}>
                <option value="">Selecione...</option>
                {termTypeOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </HelpField>
            <HelpField label={h('term_number').label} optional hint={h('term_number').hint} example={h('term_number').example}>
              <input value={v.term_number} onChange={set('term_number')} className={input} />
            </HelpField>
            <HelpField label={h('edital_number').label} optional hint={h('edital_number').hint} example={h('edital_number').example}>
              <input value={v.edital_number} onChange={set('edital_number')} className={input} />
            </HelpField>
            <HelpField label={h('tr_number').label} optional hint={h('tr_number').hint} example={h('tr_number').example}>
              <input value={v.tr_number} onChange={set('tr_number')} className={input} />
            </HelpField>
            <HelpField label={h('signature_date').label} optional hint={h('signature_date').hint}>
              <input type="date" value={v.signature_date} onChange={set('signature_date')} className={input} />
            </HelpField>
          </>
        )}

        {step === 3 && (
          <>
            <p className="text-sm text-gray-600">O prazo de execução. É com ele que o sistema avisa quando o projeto estiver perto de vencer.</p>
            <HelpField label={h('start_date').label} optional hint={h('start_date').hint}>
              <input type="date" value={v.start_date} onChange={set('start_date')} className={input} />
            </HelpField>
            <HelpField label={h('end_date').label} optional hint={h('end_date').hint}>
              <input type="date" value={v.end_date} onChange={set('end_date')} className={input} />
            </HelpField>
          </>
        )}

        {step === 4 && (
          <>
            <HelpField label={h('approved_value').label} hint={h('approved_value').hint}>
              <CurrencyInput
                value={v.approved_value}
                onChange={(raw) => setV((p) => ({ ...p, approved_value: raw }))}
                className="w-full rounded-md border border-gray-300 py-2 pr-3 text-sm focus:border-brand focus:outline-none"
              />
            </HelpField>
            <HelpField label={h('counterpart_value').label} optional hint={h('counterpart_value').hint}>
              <CurrencyInput
                value={v.counterpart_value}
                onChange={(raw) => setV((p) => ({ ...p, counterpart_value: raw }))}
                className="w-full rounded-md border border-gray-300 py-2 pr-3 text-sm focus:border-brand focus:outline-none"
              />
            </HelpField>
          </>
        )}

        {step === 5 && (
          <>
            <p className="text-sm text-gray-600">
              Os portais de parcerias (GovGestão, SIGEF/SC e Transferegov) pedem estes textos. Preencha o que já tiver; as metas, o cronograma de desembolso e os demais campos ficam na aba Plano de trabalho do projeto.
            </p>
            <HelpField label="Justificativa" optional hint="O problema ou a necessidade que o projeto resolve, o território e quem é afetado." example="Os idosos da entidade precisam de equipamentos para as atividades diárias de cuidado e convivência.">
              <textarea value={v.justification} onChange={set('justification')} rows={4} className={input} />
            </HelpField>
            <HelpField label="Objetivo geral" optional hint="Uma frase com o propósito central, começando com um verbo no infinitivo." example="Melhorar as condições de cuidado e convivência dos idosos atendidos.">
              <textarea value={v.general_objective} onChange={set('general_objective')} rows={2} className={input} />
            </HelpField>
            <HelpField label="Público-alvo" optional hint="Quem será beneficiado e quantas pessoas, se souber." example="60 idosos residentes na instituição.">
              <textarea value={v.target_audience} onChange={set('target_audience')} rows={2} className={input} />
            </HelpField>
          </>
        )}

        {step === total - 1 && (
          <>
            <p className="text-sm text-gray-600">Confira os dados. Você poderá alterar qualquer um depois, em Editar.</p>
            <dl className="divide-y divide-gray-100 rounded-lg border border-gray-200 text-sm">
              {summary.map(([k, val]) => (
                <div key={k} className="flex gap-3 px-3 py-2">
                  <dt className="w-32 shrink-0 text-gray-500">{k}</dt>
                  <dd className="min-w-0 break-words text-gray-900">{val || <span className="text-gray-400">não informado</span>}</dd>
                </div>
              ))}
            </dl>
            <HelpField label={h('notes').label} optional hint={h('notes').hint}>
              <textarea value={v.notes} onChange={set('notes')} rows={2} className={input} />
            </HelpField>
            <p className="text-xs text-gray-500">
              Depois de criar, você poderá cadastrar os itens do orçamento, anexar documentos e registrar notas fiscais na página do projeto.
            </p>
          </>
        )}

        {error && <p className="text-sm text-status-danger">{error}</p>}
      </div>
    </WizardModal>
  );
}
