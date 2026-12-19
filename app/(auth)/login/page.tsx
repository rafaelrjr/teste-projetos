import { getTenantBranding, PRODUCT_NAME } from '@/lib/tenant';
import { getPublicLogoUrl } from '@/lib/utils/logo';
import { LoginForm } from '@/components/auth/login-form';
import Link from 'next/link';
import { signupEnabled } from '@/lib/legal';
import { DemoAccounts } from '@/components/auth/demo-accounts';

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ instituicao?: string }> }) {
  const demo = process.env.DEMO_MODE === 'true';
  const { instituicao } = await searchParams;
  const demoSlug = demo && instituicao && /^[a-z0-9-]{1,60}$/.test(instituicao) ? instituicao : undefined;

  // Nome e logo vêm da organização identificada pelo endereço acessado
  // (subdomínio, domínio próprio ou única organização existente). Se não der
  // para identificar, mostra o visual neutro do produto.
  const branding = await getTenantBranding(demoSlug);
  const logoUrl = getPublicLogoUrl(branding?.logo_path ?? null);

  return (
    <>
      <LoginForm
        companyName={branding?.company_name ?? PRODUCT_NAME}
        logoUrl={logoUrl}
        organizationId={branding?.organization_id ?? null}
      />
      {signupEnabled() && !branding && (
        <p className="fixed inset-x-0 bottom-4 text-center text-sm text-gray-500">
          Sua instituição ainda não usa o {PRODUCT_NAME}?{' '}
          <Link href="/cadastro" className="font-medium text-brand-dark underline">Criar conta grátis</Link>
        </p>
      )}
      {demo && <DemoAccounts currentSlug={demoSlug} />}
    </>
  );
}
