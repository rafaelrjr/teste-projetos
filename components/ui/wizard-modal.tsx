'use client';

import { X } from 'lucide-react';
import { useEscape } from '@/lib/hooks/use-escape';

// Moldura de "tela sobreposta" usada pelos assistentes (configuração inicial e
// cadastro de projeto): fundo escurecido, barra de progresso e área de conteúdo
// com rolagem. Os botões ficam no rodapé, sempre visíveis — inclusive no celular.
export function WizardModal({
  title,
  step,
  totalSteps,
  onClose,
  closeLabel = 'Fechar',
  children,
  footer,
}: {
  title: string;
  step: number; // 0-based
  totalSteps: number;
  onClose?: () => void;
  closeLabel?: string;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  useEscape(Boolean(onClose), () => onClose?.());
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="flex max-h-[100dvh] w-full max-w-xl flex-col rounded-t-2xl bg-white shadow-xl sm:max-h-[90vh] sm:rounded-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-gray-100 px-5 py-4">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-brand">
              Passo {step + 1} de {totalSteps}
            </p>
            <h2 className="truncate text-lg font-semibold text-gray-900">{title}</h2>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={closeLabel}
              title={closeLabel}
              className="rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
            >
              <X size={18} />
            </button>
          )}
        </div>

        <div className="flex gap-1 px-5 pt-3" aria-hidden>
          {Array.from({ length: totalSteps }).map((_, i) => (
            <div key={i} className={`h-1.5 flex-1 rounded-full ${i <= step ? 'bg-brand' : 'bg-gray-200'}`} />
          ))}
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>

        <div className="flex items-center justify-between gap-2 border-t border-gray-100 px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          {footer}
        </div>
      </div>
    </div>
  );
}

// Campo com explicação curta embaixo: o objetivo é a pessoa tirar a dúvida ali
// mesmo, sem precisar procurar ajuda. `hint` diz o que é; `example` mostra como preencher.
export function HelpField({
  label,
  hint,
  example,
  optional,
  error,
  children,
}: {
  label: string;
  hint: string;
  example?: string;
  optional?: boolean;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-gray-800">
        {label}
        {optional && <span className="ml-1 text-xs font-normal text-gray-400">(opcional)</span>}
      </label>
      {children}
      <p className="mt-1 text-xs leading-snug text-gray-500">
        {hint}
        {example && <span className="text-gray-400"> Ex.: {example}</span>}
      </p>
      {error && <p className="mt-1 text-xs text-status-danger">{error}</p>}
    </div>
  );
}
