'use client';

import { useActionState, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { createRequirement, type RequirementFormState } from '@/lib/actions/requisitos';

export function RequirementForm({ projectId }: { projectId: string }) {
  const [open, setOpen] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const [state, formAction, pending] = useActionState<RequirementFormState, FormData>(
    async (prevState, formData) => {
      const result = await createRequirement(prevState, formData);
      if (result.message) {
        formRef.current?.reset();
        setOpen(false);
      }
      return result;
    },
    {}
  );

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-1.5 rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
      >
        <Plus size={14} />
        Cadastrar requisito manualmente
      </button>
    );
  }

  return (
    <form ref={formRef} action={formAction} className="rounded-2xl border border-gray-200 bg-gray-50 p-4">
      <input type="hidden" name="project_id" value={projectId} />

      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-medium text-gray-800">Novo requisito</h3>
        <button type="button" onClick={() => setOpen(false)} className="text-gray-400 hover:text-gray-700">
          <X size={16} />
        </button>
      </div>

      <div className="space-y-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Descrição</label>
          <input aria-label="Descrição"
            name="description"
            required
            placeholder="ex: Aquisição de bens permanentes permitida"
            className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm"
          />
          {state.errors?.description && (
            <p className="mt-1 text-xs text-status-danger">{state.errors.description[0]}</p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">Categoria</label>
            <select aria-label="Categoria" name="category" className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm">
              <option value="informativo">Informativo</option>
              <option value="permitido">Permitido</option>
              <option value="proibido">Proibido</option>
              <option value="obrigatorio">Obrigatório</option>
              <option value="prazo">Prazo</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">Status</label>
            <select aria-label="Status" name="status" className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm">
              <option value="pendente">Pendente</option>
              <option value="atendido">Atendido</option>
              <option value="nao_aplicavel">Não aplicável</option>
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Fonte (opcional)</label>
          <input aria-label="Fonte (opcional)"
            name="source_reference"
            placeholder="ex: Edital nº 04/2026, item 6.2"
            className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm"
          />
        </div>
      </div>

      {state.error && <p className="mt-2 text-xs text-status-danger">{state.error}</p>}

      <button
        type="submit"
        disabled={pending}
        className="mt-3 rounded-md bg-brand px-4 py-1.5 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-50"
      >
        {pending ? 'Salvando...' : 'Salvar requisito'}
      </button>
    </form>
  );
}
