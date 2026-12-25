// Esqueleto da página do projeto: título, resumo e abas aparecem na hora, o conteúdo chega em seguida.
export default function Loading() {
  return (
    <div role="status" aria-live="polite" aria-label="Carregando o projeto" className="animate-pulse space-y-4">
      <div className="h-7 w-64 max-w-full rounded-lg bg-gray-200" />
      <div className="h-4 w-48 rounded bg-gray-200" />
      <div className="h-28 rounded-2xl bg-white" />
      <div className="flex gap-3 border-b border-gray-200 pb-3">
        <div className="h-5 w-16 rounded bg-gray-200" />
        <div className="h-5 w-16 rounded bg-gray-200" />
        <div className="h-5 w-20 rounded bg-gray-200" />
        <div className="h-5 w-14 rounded bg-gray-200" />
      </div>
      <div className="h-16 rounded-2xl bg-white" />
      <div className="h-16 rounded-2xl bg-white" />
      <span className="sr-only">Carregando…</span>
    </div>
  );
}
