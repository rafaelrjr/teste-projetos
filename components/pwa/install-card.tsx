'use client';

import { useEffect, useState } from 'react';
import { Download, Share, CheckCircle2 } from 'lucide-react';

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

// Cartão "Instale o app no celular". No Android/Chrome abre o pedido de instalação do próprio
// navegador; no iPhone não existe esse botão (limite da Apple), então mostramos o passo a passo.
export function InstallCard() {
  const [deferred, setDeferred] = useState<InstallEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as unknown as { standalone?: boolean }).standalone === true;
    setInstalled(standalone);
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as InstallEvent);
    };
    const onInstalled = () => setInstalled(true);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (installed) {
    return (
      <div className="flex items-center gap-3 rounded-2xl bg-white p-4">
        <CheckCircle2 className="text-status-ok" size={22} />
        <p className="text-sm font-medium text-gray-800">Você está usando o app instalado.</p>
      </div>
    );
  }

  async function install() {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice;
    setDeferred(null);
  }

  return (
    <div className="rounded-2xl bg-gradient-navy p-4 text-white">
      <div className="flex items-center gap-3.5">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand">
          <Download size={24} />
        </span>
        <div className="min-w-0">
          <p className="text-base font-bold">Instale o app no celular</p>
          <p className="mt-0.5 text-sm text-[#B7C0D1]">Abre em tela cheia, com a logo da sua instituição na tela inicial.</p>
        </div>
      </div>

      {deferred ? (
        <button
          type="button"
          onClick={install}
          className="mt-3.5 flex min-h-[48px] w-full items-center justify-center rounded-xl bg-white text-base font-bold text-[#1F2A44]"
        >
          Instalar
        </button>
      ) : ios ? (
        <p className="mt-3.5 rounded-xl bg-white/10 p-3 text-sm text-[#E4E9F2]">
          No iPhone: toque em <Share size={14} className="mx-0.5 inline align-text-bottom" /> <b>Compartilhar</b> na barra do Safari e escolha <b>Adicionar à Tela de Início</b>.
        </p>
      ) : (
        <p className="mt-3.5 rounded-xl bg-white/10 p-3 text-sm text-[#E4E9F2]">
          No menu do navegador (⋮), escolha <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>. Se a opção não aparecer, abra o sistema pelo Chrome.
        </p>
      )}
    </div>
  );
}
