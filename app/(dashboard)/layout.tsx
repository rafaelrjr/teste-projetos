import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import { Sidebar } from '@/components/layout/sidebar';
import { MobileTabBar } from '@/components/layout/mobile-tab-bar';
import { getOrganizationSettings } from '@/lib/actions/configuracoes';
import { getPublicLogoUrl } from '@/lib/utils/logo';
import { getEntitlements } from '@/lib/billing/entitlements';
import { hasFeature } from '@/lib/billing/features';
import { currentOwnerEmail } from '@/lib/auth/owner';
import { getCurrentProfile, getCurrentUser } from '@/lib/data/request';
import { BillingBanner } from '@/components/billing/billing-banner';
import { brDate, deletionDate } from '@/lib/billing/retention';
import { OnboardingWizard } from '@/components/configuracoes/onboarding-wizard';
import { PRODUCT_NAME } from '@/lib/product';
import { OfflineSync } from '@/components/pwa/offline-sync';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  // Tudo que o layout precisa é pedido ao mesmo tempo (antes era uma consulta depois da outra,
  // o que somava a espera de cada uma — principalmente no 4G do celular). Os resultados que
  // outras partes da página também usam vêm de cache por requisição (lib/data/request.ts).
  const [orgSettings, profile, entitlements, ownerEmail] = await Promise.all([
    getOrganizationSettings().catch(() => null),
    getCurrentProfile(),
    getEntitlements(),
    currentOwnerEmail(),
  ]);
  // Em modo consulta: mostra a data a partir da qual os dados podem ser excluídos.
  let deleteOn: string | null = null;
  if (entitlements && !entitlements.can_write) {
    const supabase = await createClient();
    const { data: org } = await supabase.from('organizations').select('inactive_since, retention_final_at').limit(1).maybeSingle();
    if (org?.inactive_since) deleteOn = brDate(deletionDate(org.inactive_since, org.retention_final_at));
  }
  const isOwner = Boolean(ownerEmail);
  const logoUrl = getPublicLogoUrl(orgSettings?.logo_path ?? null);
  const companyName = orgSettings?.company_name ?? PRODUCT_NAME;

  // Assistente de configuração inicial: só para administradores, até concluírem.
  const showOnboarding = profile?.role === 'admin' && Boolean(orgSettings) && !orgSettings?.onboarding_completed_at;

  async function signOut() {
    'use server';
    const supabase = await createClient();
    await supabase.auth.signOut();
    redirect('/login');
  }

  return (
    <div className="flex min-h-dvh">
      <Sidebar onSignOut={signOut} companyName={orgSettings?.company_name} logoUrl={logoUrl} isOwner={isOwner} />
      <MobileTabBar />
      {/* No celular o menu lateral não existe: faixa no topo com a marca da instituição
          (senha, sair e o resto ficam na aba "Mais"). */}
      <header className="fixed inset-x-0 top-0 z-10 flex items-center gap-2.5 bg-sidebar px-4 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))] md:hidden">
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoUrl} alt="" className="h-7 w-7 shrink-0 rounded-md bg-white object-contain p-0.5" />
        ) : (
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-brand text-[10px] font-bold text-white">
            {companyName.slice(0, 2).toUpperCase()}
          </span>
        )}
        <span className="truncate text-sm font-semibold text-white">{companyName}</span>
      </header>
      <OfflineSync />
      <OnboardingWizard show={showOnboarding} settings={orgSettings ?? null} brandColorEnabled={hasFeature(entitlements, 'brand_color')} />
      <main className="min-w-0 flex-1 overflow-x-clip p-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-[calc(3.75rem+env(safe-area-inset-top))] md:p-8 md:pb-8">
        <BillingBanner e={entitlements} isAdmin={profile?.role === 'admin'} deleteOn={deleteOn} />
        {children}
      </main>
    </div>
  );
}
