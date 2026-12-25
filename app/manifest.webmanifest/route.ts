import { NextResponse } from 'next/server';
import { getOrganizationSettings } from '@/lib/actions/configuracoes';
import { getTenantBranding } from '@/lib/tenant';
import { PRODUCT_NAME } from '@/lib/product';
import { appIconUrl } from '@/lib/utils/pwa';

// Manifesto do app instalável (PWA). O navegador lê este arquivo para saber o nome, a cor e o ícone
// do aplicativo. Logado, traz o nome e a logo da instituição; sem login, a marca do endereço.
export const dynamic = 'force-dynamic';

export async function GET() {
  const settings = (await getOrganizationSettings().catch(() => null)) ?? (await getTenantBranding().catch(() => null));
  const name = settings?.company_name ? `${settings.company_name} · ${PRODUCT_NAME}` : PRODUCT_NAME;
  const shortName = (settings?.company_name ?? PRODUCT_NAME).slice(0, 12);
  const logo = settings?.logo_path ?? null;
  const color = settings?.brand_color ?? null;

  const manifest = {
    name,
    short_name: shortName,
    description: 'Elaboração, acompanhamento, execução e prestação de contas de projetos.',
    id: '/dashboard',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    lang: 'pt-BR',
    background_color: '#F1F4F9',
    theme_color: '#1B2436',
    icons: [
      { src: appIconUrl(logo, color, 192), sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: appIconUrl(logo, color, 512), sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: appIconUrl(logo, color, 512, true), sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Projetos', url: '/projetos' },
      { name: 'Pedidos e sugestões', url: '/suporte' },
    ],
  };

  return new NextResponse(JSON.stringify(manifest), {
    headers: { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'private, max-age=0, must-revalidate' },
  });
}
