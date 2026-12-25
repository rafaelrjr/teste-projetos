// Tela mostrada pelo app instalado quando a pessoa abre sem internet (ver public/sw.js).
export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 p-8 text-center">
      <h1 className="text-xl font-semibold text-gray-900">Sem conexão</h1>
      <p className="max-w-xs text-sm text-gray-600">
        Não foi possível abrir o sistema agora. Confira a internet do celular e tente de novo. Nada do que você lançou foi perdido.
      </p>
      <a href="/dashboard" className="mt-2 inline-flex min-h-[48px] items-center rounded-xl bg-brand px-6 font-semibold text-white">
        Tentar de novo
      </a>
    </main>
  );
}
