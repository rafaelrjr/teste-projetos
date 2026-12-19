'use client';

import { useActionState, useEffect, useState, useId } from 'react';
import { useRouter } from 'next/navigation';
import { createProject, updateProject, type ProjectFormState } from '@/lib/actions/projetos';
import type { Project } from '@/lib/types/projeto';
import { CurrencyInput } from '@/components/ui/currency-input';
import { PROJECT_HELP, type ProjectHelpKey } from '@/lib/help/project-fields';

const hintOf = (k: ProjectHelpKey) => PROJECT_HELP[k].hint;

type Lookup = { id: string; name: string; active?: boolean };
type Option = { value: string; label: string };

export function ProjectForm({
  fundingSources,
  statuses,
  termTypeOptions,
  customFields = [],
  initialData,
}: {
  fundingSources: Lookup[];
  statuses: Lookup[];
  termTypeOptions: Option[];
  customFields?: Option[];
  initialData?: Project;
}) {
  const isEditing = Boolean(initialData);
  const [state, formAction, pending] = useActionState<ProjectFormState, FormData>(
    isEditing ? updateProject : createProject,
    {}
  );

  const router = useRouter();
  // Depois de criar, abre a página do projeto (antes o formulário ficava preenchido na tela).
  useEffect(() => {
    if (state.projectId) router.push(`/projetos/${state.projectId}`);
  }, [state.projectId, router]);

  const [fundingSourceId, setFundingSourceId] = useState(initialData?.funding_source_id ?? '');
  // Campos de emenda aparecem quando a fonte escolhida é uma "emenda" (qualquer nome que contenha a palavra).
  const isEmendaParlamentar = /emenda/i.test(fundingSources.find((f) => f.id === fundingSourceId)?.name ?? '');

  const [approvedValue, setApprovedValue] = useState(initialData ? String(initialData.approved_value) : '');
  const [counterpartValue, setCounterpartValue] = useState(String(initialData?.counterpart_value ?? 0));

  return (
    <form action={formAction} className="max-w-2xl space-y-6">
      {isEditing && <input type="hidden" name="project_id" value={initialData!.id} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label="Código interno" name="code" hint={hintOf('code')} defaultValue={initialData?.code} error={state.errors?.code} required />
        <Field
          label="Ano"
          name="year"
          hint={hintOf('year')}
          type="number"
          defaultValue={String(initialData?.year ?? new Date().getFullYear())}
          error={state.errors?.year}
          required
        />
      </div>

      <Field label="Título" name="title" hint={hintOf('title')} defaultValue={initialData?.title} error={state.errors?.title} required />
      <Field label="Objeto" name="object" hint={hintOf('object')} as="textarea" defaultValue={initialData?.object ?? undefined} />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Fonte de recurso</label>
          <select aria-label="Fonte de recurso"
            name="funding_source_id"
            value={fundingSourceId}
            onChange={(e) => setFundingSourceId(e.target.value)}
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-brand focus:outline-none"
          >
            <option value="">Selecione...</option>
            {fundingSources.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-gray-500">{hintOf('funding_source_id')}</p>
        </div>
        <SelectField label="Status" name="status_id" hint={hintOf('status_id')} options={statuses} defaultValue={initialData?.status_id ?? undefined} />
      </div>

      {isEmendaParlamentar && (
        <Field
          label="Número da emenda (opcional)"
          name="parliamentary_amendment_number" hint={hintOf('parliamentary_amendment_number')}
          defaultValue={initialData?.parliamentary_amendment_number ?? undefined}
        />
      )}

      <Field label="Concedente / Parceiro" name="granting_partner" hint={hintOf('granting_partner')} defaultValue={initialData?.granting_partner ?? undefined} />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Field label="Nº do edital" name="edital_number" hint={hintOf('edital_number')} defaultValue={initialData?.edital_number ?? undefined} />
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Tipo de termo</label>
          <select aria-label="Tipo de termo"
            name="term_type"
            defaultValue={initialData?.term_type ?? ''}
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-brand focus:outline-none"
          >
            <option value="">Selecione...</option>
            {termTypeOptions.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-gray-500">{hintOf('term_type')}</p>
        </div>
        <Field label="Nº do termo" name="term_number" hint={hintOf('term_number')} defaultValue={initialData?.term_number ?? undefined} />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label="Nº do TR" name="tr_number" hint={hintOf('tr_number')} defaultValue={initialData?.tr_number ?? undefined} />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Field label="Assinatura" name="signature_date" hint={hintOf('signature_date')} type="date" defaultValue={initialData?.signature_date ?? undefined} />
        <Field label="Início da vigência" name="start_date" hint={hintOf('start_date')} type="date" defaultValue={initialData?.start_date ?? undefined} />
        <Field label="Fim da vigência" name="end_date" hint={hintOf('end_date')} type="date" defaultValue={initialData?.end_date ?? undefined} />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Valor aprovado (R$)</label>
          <CurrencyInput
            name="approved_value"
            value={approvedValue}
            onChange={setApprovedValue}
            required
            className="w-full rounded-md border border-gray-300 py-2 pr-3 text-sm focus:border-brand focus:outline-none"
          />
          <p className="mt-1 text-xs text-gray-500">{hintOf('approved_value')}</p>
          {state.errors?.approved_value && <p className="mt-1 text-xs text-status-danger">{state.errors.approved_value[0]}</p>}
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Contrapartida (R$)</label>
          <CurrencyInput
            name="counterpart_value"
            value={counterpartValue}
            onChange={setCounterpartValue}
            className="w-full rounded-md border border-gray-300 py-2 pr-3 text-sm focus:border-brand focus:outline-none"
          />
          <p className="mt-1 text-xs text-gray-500">{hintOf('counterpart_value')}</p>
        </div>
      </div>

      {customFields.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {customFields.map((f) => (
            <Field key={f.value} label={f.label} name={`cf__${f.value}`} defaultValue={initialData?.custom_values?.[f.value] ?? undefined} />
          ))}
        </div>
      )}

      <Field label="Observações" name="notes" hint={hintOf('notes')} as="textarea" defaultValue={initialData?.notes ?? undefined} />

      {state.message && (
        <p
          className={`text-sm ${
            state.projectId || state.message.includes('sucesso') ? 'text-status-ok' : 'text-status-danger'
          }`}
        >
          {state.message}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-50"
      >
        {pending ? 'Salvando...' : isEditing ? 'Salvar alterações' : 'Salvar projeto'}
      </button>
    </form>
  );
}

function Field({
  label,
  name,
  type = 'text',
  step,
  defaultValue,
  required,
  error,
  as,
  hint,
}: {
  hint?: string;
  label: string;
  name: string;
  type?: string;
  step?: string;
  defaultValue?: string;
  required?: boolean;
  error?: string[];
  as?: 'textarea';
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-gray-700">{label}</label>
      {as === 'textarea' ? (
        <textarea
          id={id}
          name={name}
          rows={3}
          defaultValue={defaultValue}
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-brand focus:outline-none"
        />
      ) : (
        <input
          id={id}
          type={type}
          step={step}
          name={name}
          required={required}
          defaultValue={defaultValue}
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-brand focus:outline-none"
        />
      )}
      {hint && <p className="mt-1 text-xs text-gray-500">{hint}</p>}
      {error && <p className="mt-1 text-xs text-status-danger">{error[0]}</p>}
    </div>
  );
}

function SelectField({
  label,
  name,
  options,
  defaultValue,
  hint,
}: {
  hint?: string;
  label: string;
  name: string;
  options: Lookup[];
  defaultValue?: string;
}) {
  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-gray-700">{label}</label>
      <select
        name={name}
        defaultValue={defaultValue ?? ''}
        className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-brand focus:outline-none"
      >
        <option value="">Selecione...</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
      {hint && <p className="mt-1 text-xs text-gray-500">{hint}</p>}
    </div>
  );
}
