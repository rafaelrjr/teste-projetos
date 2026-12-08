'use client';

import { useEffect, useState } from 'react';

// Cobre erros que acontecem no próprio layout raiz (fora do alcance do
// app/error.tsx) — precisa definir <html>/<body> porque substitui o
// layout inteiro quando entra em ação.

// Mesmo caso explicado em app/error.tsx: página aberta de uma versão
// antiga do sistema chamando uma função que não existe mais no servidor.
function isStaleVersionError(error: Error) {
  return /Server Action .*was not found|Failed to find Server Action/i.test(error.message ?? '');
}

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    console.error(error);
  }, [error]);

  if (isStaleVersionError(error)) {
    return (
      <html lang="pt-BR">
        <body className="min-h-screen bg-[#F1F4F9] text-gray-900 antialiased">
          <div className="flex min-h-screen flex-col items-center justify-center px-4 text-center">
            <h1 className="mb-1 text-lg font-semibold text-gray-900">O sistema foi atualizado</h1>
            <p className="mb-2 max-w-sm text-sm text-gray-500">
              Uma nova versão do sistema foi publicada enquanto esta página estava aberta, por isso ela ficou
              desatualizada.
            </p>
            <p className="mb-6 max-w-sm text-sm font-medium text-gray-700">
              A última ação que você fez NÃO foi concluída. Recarregue a página e refaça essa ação.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              Recarregar a página
            </button>
          </div>
        </body>
      </html>
    );
  }

  const details = [
    `Mensagem: ${error.message || '(sem mensagem)'}`,
    error.digest ? `Código: ${error.digest}` : null,
    `Página: ${typeof window !== 'undefined' ? window.location.href : ''}`,
    `Data/hora: ${new Date().toLocaleString('pt-BR')}`,
  ]
    .filter(Boolean)
    .join('\n');

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(details);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // segue sem copiar automaticamente — o texto já está visível na tela
    }
  }

  return (
    <html lang="pt-BR">
      <body className="min-h-screen bg-[#F1F4F9] text-gray-900 antialiased">
        <div className="flex min-h-screen flex-col items-center justify-center px-4 text-center">
          <h1 className="mb-1 text-lg font-semibold text-gray-900">Algo deu errado</h1>
          <p className="mb-6 max-w-sm text-sm text-gray-500">
            Ocorreu um problema inesperado ao carregar o sistema. Tente novamente — se o problema continuar,
            copie os detalhes técnicos abaixo e avise a coordenação.
          </p>
          <div className="mb-5 flex gap-2">
            <button
              onClick={() => reset()}
              className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              Tentar novamente
            </button>
            <button
              onClick={() => window.location.reload()}
              className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Recarregar página
            </button>
          </div>
          <div className="w-full max-w-md rounded-lg border border-gray-200 bg-white p-3 text-left">
            <div className="mb-1.5 flex items-center justify-between">
              <p className="text-xs font-semibold text-gray-500">Detalhes técnicos</p>
              <button onClick={handleCopy} className="text-xs text-blue-600 hover:underline">
                {copied ? 'Copiado' : 'Copiar'}
              </button>
            </div>
            <pre className="whitespace-pre-wrap break-words font-mono text-[11px] text-gray-600">{details}</pre>
          </div>
        </div>
      </body>
    </html>
  );
}
