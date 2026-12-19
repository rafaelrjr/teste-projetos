import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import { Sidebar } from '@/components/layout/sidebar';
import { MobileTabBar } from '@/components/layout/mobile-tab-bar';
import { getOrganizationSettings } from '@/lib/actions/configuracoes';
import { getPublicLogoUrl } from '@/lib/utils/logo';
import { getEntitlements } from '@/lib/billing/entitlements';
import { currentOwnerEmail } from '@/lib/auth/owner';
import { BillingBanner } from '@/components/billing/billing-banner';
import { OnboardingWizard } from '@/components/configuracoes/onboarding-wizard';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login');

  // getOrganizationSettings() exige estar autenticado (RLS já garante isso
  // aqui, pois já checamos `user` acima) — se falhar por qualquer motivo,
  // a sidebar cai no nome/ícone padrão em vez de quebrar a página.
  const orgSettings = await getOrganizationSettings().catch(() => null);
  const logoUrl = getPublicLogoUrl(orgSettings?.logo_path ?? null);

  // Assistente de configuração inicial: só para administradores, até concluírem.
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  const showOnboarding = profile?.role === 'admin' && Boolean(orgSettings) && !orgSettings?.onboarding_completed_at;

  const entitlements = await getEntitlements();
  const isOwner = Boolean(await currentOwnerEmail());

  async function signOut() {
    'use server';
    const supabase = await createClient();
    await supabase.auth.signOut();
    redirect('/login');
  }

  return (
    <div className="flex min-h-screen">
      <Sidebar onSignOut={signOut} companyName={orgSettings?.company_name} logoUrl={logoUrl} isOwner={isOwner} />
      <MobileTabBar />
      {/* No celular o menu lateral não existe: faixa no topo com senha e sair */}
      <div className="fixed inset-x-0 top-0 z-10 flex h-11 items-center justify-between bg-sidebar px-4 text-xs text-white md:hidden">
        <span className="truncate font-semibold">{orgSettings?.company_name ?? 'Peo Projetos'}</span>
        <div className="flex shrink-0 items-center gap-4">
          <a href="/minha-senha" className="text-sidebar-muted">Minha senha</a>
          <form action={signOut}>
            <button type="submit" className="text-sidebar-muted">Sair</button>
          </form>
        </div>
      </div>
      <OnboardingWizard show={showOnboarding} settings={orgSettings ?? null} />
      <main className="flex-1 p-5 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-16 md:p-8 md:pb-8">
        <BillingBanner e={entitlements} isAdmin={profile?.role === 'admin'} />
        {children}
      </main>
    </div>
  );
}
