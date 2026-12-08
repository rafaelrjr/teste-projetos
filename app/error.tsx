'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, RotateCw, Copy, Check, RefreshCw } from 'lucide-react';

// Este arquivo é uma convenção do Next.js: se qualquer erro não tratado
// acontecer em alguma página do sistema, em vez da tela branca genérica
// "Application error: a client-side exception has occurred" (sem nenhuma
// explicação para quem está usando), aparece esta tela em português com
// botões para tentar de novo — e, pra facilitar o diagnóstico, um bloco
// com os detalhes técnicos que dá pra copiar.

// Erro típico logo depois que o sistema é atualizado (nova publicação na
// Vercel): a página que ficou aberta no navegador ainda é da versão
// ANTIGA e tenta chamar uma função do servidor que não existe mais na
// versão nova. "Tentar novamente" não resolve nesse caso (o navegador
// continua com o código antigo) — só recarregar a página inteira resolve.
// Por isso esse caso tem tela e mensagem próprias.
function isStaleVersionError(error: Error) {
  return /Server Action .*was not found|Failed to find Server Action/i.test(error.message ?? '');
}

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    // Sempre manda pro console do navegador, mesmo que ninguém abra o
    // bloco de detalhes abaixo — ajuda quem souber abrir o DevTools (F12).
    console.error(error);
  }, [error]);

  if (isStaleVersionError(error)) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F1F4F9] px-4 text-center">
        <div className="mb-4 rounded-full bg-brand-50 p-3">
          <RefreshCw className="h-8 w-8 text-brand" />
        </div>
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
          className="flex items-center gap-2 rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark"
        >
          <RefreshCw size={14} />
          Recarregar a página
        </button>
      </div>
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
      // navegador sem permissão de clipboard — o texto já está visível
      // na tela pra copiar manualmente
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F1F4F9] px-4 text-center">
      <div className="mb-4 rounded-full bg-status-danger-50 p-3">
        <AlertTriangle className="h-8 w-8 text-status-danger" />
      </div>
      <h1 className="mb-1 text-lg font-semibold text-gray-900">Algo deu errado</h1>
      <p className="mb-6 max-w-sm text-sm text-gray-500">
        Ocorreu um problema inesperado nesta página. Tente novamente — se o problema continuar, copie os
        detalhes técnicos abaixo e avise a coordenação.
      </p>

      <div className="mb-5 flex gap-2">
        <button
          onClick={() => reset()}
          className="flex items-center gap-2 rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark"
        >
          <RotateCw size={14} />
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
          <button
            onClick={handleCopy}
            className="flex items-center gap-1 text-xs text-brand hover:underline"
          >
            {copied ? <Check size={12} /> : <Copy size={12} />}
            {copied ? 'Copiado' : 'Copiar'}
          </button>
        </div>
        <pre className="whitespace-pre-wrap break-words font-mono text-[11px] text-gray-600">{details}</pre>
      </div>
    </div>
  );
}
