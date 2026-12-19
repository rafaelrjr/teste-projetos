'use client';

// Área de texto livre dentro do documento: o usuário digita direto na página
// antes de imprimir. Não é salva (só vale para esta impressão).
export function EditableBlock({ placeholder, lines = 4 }: { placeholder: string; lines?: number }) {
  return (
    <div
      contentEditable
      suppressContentEditableWarning
      data-placeholder={placeholder}
      style={{ minHeight: `${lines * 1.4}rem` }}
      className="editable-block mb-3 whitespace-pre-wrap rounded border border-dashed border-gray-300 px-2 py-1.5 text-sm text-gray-900 outline-none focus:border-brand print:border-0 print:p-0"
    />
  );
}
