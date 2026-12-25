'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, FolderKanban, MessageSquarePlus, MoreHorizontal, Plus } from 'lucide-react';
import { LaunchSheet } from '@/components/layout/launch-sheet';

const LEFT = [
  { href: '/dashboard', label: 'Início', icon: LayoutDashboard },
  { href: '/projetos', label: 'Projetos', icon: FolderKanban },
];
const RIGHT = [
  { href: '/suporte', label: 'Pedidos', icon: MessageSquarePlus },
  { href: '/mais', label: 'Mais', icon: MoreHorizontal },
];

// Barra inferior do celular: 2 atalhos, botão "+" no centro (lançar nota, foto, meta...) e 2 atalhos.
// "Mais" reúne o que não cabe na barra (configurações, senha, instalar o app, sair).
export function MobileTabBar() {
  const pathname = usePathname();
  const [launchOpen, setLaunchOpen] = useState(false);

  function isActive(href: string) {
    if (href === '/mais') return pathname === '/mais' || pathname.startsWith('/configuracoes') || pathname.startsWith('/minha-senha');
    return pathname === href || pathname.startsWith(href + '/');
  }

  const item = ({ href, label, icon: Icon }: (typeof LEFT)[number]) => {
    const active = isActive(href);
    return (
      <Link
        key={href}
        href={href}
        aria-current={active ? 'page' : undefined}
        className={`flex min-h-[52px] min-w-[64px] flex-col items-center justify-center gap-0.5 text-xs font-semibold ${
          active ? 'text-brand' : 'text-gray-600'
        }`}
      >
        <Icon size={22} />
        {label}
      </Link>
    );
  };

  return (
    <>
      <nav
        aria-label="Principal"
        className="fixed bottom-0 left-0 right-0 z-20 flex items-start justify-around border-t border-gray-200 bg-white px-1.5 pt-2 md:hidden"
        style={{ paddingBottom: 'calc(0.5rem + env(safe-area-inset-bottom))' }}
      >
        {LEFT.map(item)}
        <button
          type="button"
          onClick={() => setLaunchOpen(true)}
          aria-label="Lançar"
          className="-mt-6 flex h-14 w-14 items-center justify-center rounded-full bg-brand text-white shadow-lg shadow-brand/40"
        >
          <Plus size={28} strokeWidth={2.4} />
        </button>
        {RIGHT.map(item)}
      </nav>
      <LaunchSheet open={launchOpen} onClose={() => setLaunchOpen(false)} />
    </>
  );
}
