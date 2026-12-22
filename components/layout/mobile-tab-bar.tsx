'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, FolderKanban, Settings, MessageSquarePlus } from 'lucide-react';

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/projetos', label: 'Projetos', icon: FolderKanban },
  { href: '/suporte', label: 'Pedidos', icon: MessageSquarePlus },
  { href: '/configuracoes', label: 'Config.', icon: Settings },
];

export function MobileTabBar() {
  const pathname = usePathname();

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-10 flex bg-sidebar md:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(href + '/');
        return (
          <Link
            key={href}
            href={href}
            className={`flex min-h-[52px] flex-1 flex-col items-center justify-center gap-0.5 py-2.5 text-xs font-medium ${
              active ? 'text-white' : 'text-sidebar-muted'
            }`}
          >
            <Icon size={18} />
            {label}
          </Link>
        );
      })}
    </div>
  );
}
