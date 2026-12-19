'use client';

import { useActionState, useRef } from 'react';
import { uploadProjectDocument, type UploadDocumentState } from '@/lib/actions/documentos';

type Option = { value: string; label: string };

export function DocumentUploadForm({ projectId, typeOptions }: { projectId: string; typeOptions: Option[] }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState<UploadDocumentState, FormData>(
    async (prevState, formData) => {
      const result = await uploadProjectDocument(prevState, formData);
      if (result.message) formRef.current?.reset();
      return result;
    },
    {}
  );

  return (
    <form ref={formRef} action={formAction} className="rounded-lg border border-dashed border-gray-300 bg-gray-50 p-4">
      <input type="hidden" name="project_id" value={projectId} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Tipo de documento</label>
          <select aria-label="Tipo de documento"
            name="doc_type"
            required
            className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm"
          >
            {typeOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Arquivo</label>
          <input aria-label="Arquivo"
            type="file"
            name="file"
            required
            accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
            className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm file:mr-2 file:rounded file:border-0 file:bg-gray-100 file:px-2 file:py-1 file:text-xs"
          />
        </div>

        <div className="flex items-end">
          <button
            type="submit"
            disabled={pending}
            className="w-full whitespace-nowrap rounded-md bg-brand px-4 py-1.5 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-50 sm:w-auto"
          >
            {pending ? 'Enviando...' : 'Anexar'}
          </button>
        </div>
      </div>

      <div className="mt-2">
        <label className="mb-1 block text-xs font-medium text-gray-600">Observações (opcional)</label>
        <input aria-label="Observações (opcional)"
          type="text"
          name="notes"
          className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm"
        />
      </div>

      {state.error && <p className="mt-2 text-xs text-status-danger">{state.error}</p>}
      {state.message && <p className="mt-2 text-xs text-status-ok">{state.message}</p>}

      <p className="mt-2 text-xs text-gray-400">
        Formatos aceitos: PDF, imagem (JPG/PNG/WEBP) ou Word. Limite de 10MB por arquivo.
      </p>
    </form>
  );
}
