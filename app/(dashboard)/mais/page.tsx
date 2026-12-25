import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ChevronRight, MessageSquarePlus, Settings, KeyRound, Building2, LogOut } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { getOrganizationSettings } from '@/lib/actions/configuracoes';
import { currentOwnerEmail } from '@/lib/auth/owner';
import { getCurrentProfile } from '@/lib/data/request';
import { InstallCard } from '@/components/pwa/install-card';
import { PRODUCT_NAME } from '@/lib/product';

export const metadata = { title: 'Mais' };

const ROLE_LABEL: Record<string, string> = {
  admin: 'Administrador',
  gestor: 'Gestor',
  colaborador: 'Colaborador',
  consulta: 'Somente consulta',
};

// Aba "Mais" do celular: perfil, instalar o app e o que não cabe na barra inferior.
export default async function MaisPage() {
  const [profile, org, ownerEmail] = await Promise.all([
    getCurrentProfile(),
    getOrganizationSettings().catch(() => null),
    currentOwnerEmail(),
  ]);

  async function signOut() {
    'use server';
    const supabase = await createClient();
    await supabase.auth.signOut();
    redirect('/login');
  }

  const name = profile?.full_name ?? 'Minha conta';
  const links = [
    { href: '/suporte', label: 'Pedidos e sugestões', icon: MessageSquarePlus },
    { href: '/configuracoes', label: 'Configurações da instituição', icon: Settings },
    { href: '/minha-senha', label: 'Minha senha', icon: KeyRound },
    ...(ownerEmail ? [{ href: '/dono', label: 'Painel do dono', icon: Building2 }] : []),
  ];

  return (
    <div className="mx-auto max-w-lg space-y-3 md:max-w-xl">
      <h1 className="text-2xl font-bold tracking-tight text-gray-900">Mais</h1>

      <div className="flex items-center gap-3.5 rounded-2xl bg-white p-4">
        <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full bg-brand-50 text-xl font-bold text-brand">
          {name.charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="truncate text-[17px] font-bold text-gray-900">{name}</p>
          <p className="truncate text-[13px] text-gray-600">
            {ROLE_LABEL[profile?.role ?? ''] ?? 'Usuário'}
            {org?.company_name ? ` · ${org.company_name}` : ''}
          </p>
        </div>
      </div>

      <InstallCard />

      <nav aria-label="Mais opções" className="overflow-hidden rounded-2xl bg-white">
        {links.map(({ href, label, icon: Icon }, i) => (
          <Link
            key={href}
            href={href}
            className={`flex min-h-[60px] items-center gap-3.5 px-4 text-base font-medium text-gray-900 ${i > 0 ? 'border-t border-gray-100' : ''}`}
          >
            <Icon size={22} className="text-gray-600" />
            <span className="flex-1">{label}</span>
            <ChevronRight size={20} className="text-gray-400" />
          </Link>
        ))}
      </nav>

      <form action={signOut}>
        <button type="submit" className="flex min-h-[60px] w-full items-center gap-3.5 rounded-2xl bg-white px-4 text-base font-semibold text-status-danger">
          <LogOut size={22} /> Sair
        </button>
      </form>

      <p className="pt-2 text-center text-xs text-gray-500">{PRODUCT_NAME}</p>
    </div>
  );
}
