'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, FolderKanban, Settings, KeyRound, Building2, MessageSquarePlus } from 'lucide-react';
import { PRODUCT_NAME } from '@/lib/product';

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/projetos', label: 'Projetos', icon: FolderKanban },
  { href: '/suporte', label: 'Pedidos e sugestões', icon: MessageSquarePlus },
  { href: '/configuracoes', label: 'Configurações', icon: Settings },
];

export function Sidebar({
  onSignOut,
  companyName,
  logoUrl,
  isOwner = false,
}: {
  onSignOut: () => void;
  companyName?: string;
  logoUrl?: string | null;
  isOwner?: boolean;
}) {
  const pathname = usePathname();

  return (
    <aside className="hidden w-64 shrink-0 flex-col bg-sidebar p-4 md:flex">
      <div className="mb-6 flex items-center gap-2.5 px-2">
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoUrl} alt="Logo" className="h-9 w-9 shrink-0 rounded-lg bg-white object-contain p-1" />
        ) : (
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand text-xs font-bold text-white">
            {(companyName ?? 'SP').slice(0, 3).toUpperCase()}
          </div>
        )}
        <div className="min-w-0">
          <h1 className="truncate text-sm font-bold leading-tight text-white">{companyName ?? PRODUCT_NAME}</h1>
          <p className="text-xs text-sidebar-muted">{PRODUCT_NAME}</p>
        </div>
      </div>

      <div className="mb-3 border-t border-sidebar-border" />

      <nav className="space-y-1">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(href + '/');
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition-colors ${
                active
                  ? 'bg-brand font-semibold text-white shadow-lg shadow-brand/30'
                  : 'text-sidebar-muted hover:bg-sidebar-hover hover:text-white'
              }`}
            >
              <Icon size={18} />
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto space-y-2 border-t border-sidebar-border px-2 pt-4">
        {isOwner && (
          <Link href="/dono" className="flex items-center gap-2 text-xs text-sidebar-muted hover:text-white">
            <Building2 size={13} /> Painel do dono
          </Link>
        )}
        <Link href="/minha-senha" className="flex items-center gap-2 text-xs text-sidebar-muted hover:text-white">
          <KeyRound size={13} /> Minha senha
        </Link>
        <form action={onSignOut}>
          <button type="submit" className="text-xs text-sidebar-muted hover:text-white">
            Sair
          </button>
        </form>
      </div>
    </aside>
  );
}
