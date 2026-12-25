// Mostrada na hora ao tocar em qualquer item do menu, enquanto a página carrega no servidor.
// Antes a tela ficava parada e parecia que o toque não tinha pegado.
export default function Loading() {
  return (
    <div role="status" aria-live="polite" aria-label="Carregando" className="animate-pulse space-y-4">
      <div className="h-7 w-44 rounded-lg bg-gray-200" />
      <div className="h-32 rounded-2xl bg-white" />
      <div className="space-y-2.5">
        <div className="h-16 rounded-2xl bg-white" />
        <div className="h-16 rounded-2xl bg-white" />
        <div className="h-16 rounded-2xl bg-white" />
      </div>
      <span className="sr-only">Carregando…</span>
    </div>
  );
}
