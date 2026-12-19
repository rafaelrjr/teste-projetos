import type { Metadata, Viewport } from 'next';
import { getOrganizationSettings } from '@/lib/actions/configuracoes';
import { getPublicLogoUrl } from '@/lib/utils/logo';
import { getTenantBranding, PRODUCT_NAME } from '@/lib/tenant';
import { brandCssVars } from '@/lib/utils/color';
import { getEntitlements } from '@/lib/billing/entitlements';
import { hasFeature } from '@/lib/billing/features';
import './globals.css';

// Todo o sistema exige login (nada aqui é público), então não faz sentido o
// Next.js tentar "pré-gerar" páginas em modo estático durante o build — isso
// forçava as chaves do Supabase a estarem disponíveis já no momento do build,
// o que pode falhar dependendo de como a hospedagem injeta as variáveis de
// ambiente. Forçando renderização dinâmica, cada página só é montada quando
// alguém de fato a acessa (em tempo de execução), como já era o
// comportamento esperado por causa do middleware de autenticação.
export const dynamic = 'force-dynamic';

// viewportFit: 'cover' é o que ativa o env(safe-area-inset-*) no CSS —
// necessário para a barra inferior de navegação não ficar embaixo da
// barra de gestos do iPhone (todo iPhone a partir do X/11 em diante).
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

// Título e ícone da aba do navegador são gerados dinamicamente a partir do
// nome/logo cadastrados em Configurações > Empresa — assim, se a instituição
// mudar a logo ou o nome, a aba do navegador acompanha automaticamente, sem
// precisar mexer em código.
export async function generateMetadata(): Promise<Metadata> {
  // Logado: configurações da organização do usuário (a RLS já filtra).
  // Deslogado: marca identificada pelo endereço (tela de login).
  const settings = (await getOrganizationSettings().catch(() => null)) ?? (await getTenantBranding());
  const logoUrl = getPublicLogoUrl(settings?.logo_path ?? null);
  const companyName = settings?.company_name ?? PRODUCT_NAME;

  return {
    title: settings ? `${companyName} · ${PRODUCT_NAME}` : PRODUCT_NAME,
    description: 'Elaboração, acompanhamento, execução e prestação de contas de projetos.',
    icons: logoUrl ? { icon: logoUrl } : undefined,
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Cor da marca: da organização do usuário logado, ou da identificada pelo endereço (login).
  const settings = (await getOrganizationSettings().catch(() => null)) ?? (await getTenantBranding());
  // Logado sem a funcionalidade no plano: cor padrão. (Na tela de login vale a cor da instituição.)
  const loggedIn = Boolean(await getOrganizationSettings().catch(() => null));
  const allowColor = !loggedIn || hasFeature(await getEntitlements(), 'brand_color');
  const brandVars = brandCssVars(allowColor ? settings?.brand_color : null) as React.CSSProperties;

  return (
    <html lang="pt-BR" style={brandVars}>
      <body className="min-h-screen bg-[#F1F4F9] text-gray-900 antialiased">{children}</body>
    </html>
  );
}
