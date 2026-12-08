import { getTenantBranding, PRODUCT_NAME } from '@/lib/tenant';
import { getPublicLogoUrl } from '@/lib/utils/logo';
import { LoginForm } from '@/components/auth/login-form';

export default async function LoginPage() {
  // Nome e logo vêm da organização identificada pelo endereço acessado
  // (subdomínio, domínio próprio ou única organização existente). Se não der
  // para identificar, mostra o visual neutro do produto.
  const branding = await getTenantBranding();
  const logoUrl = getPublicLogoUrl(branding?.logo_path ?? null);

  return (
    <LoginForm
      companyName={branding?.company_name ?? PRODUCT_NAME}
      logoUrl={logoUrl}
      organizationId={branding?.organization_id ?? null}
    />
  );
}
