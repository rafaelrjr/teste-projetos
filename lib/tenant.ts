import { cache } from 'react';
import { headers } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { PRODUCT_NAME } from '@/lib/product';

// Marca (nome + logo) da organização, resolvida ANTES do login — usada na tela
// de login e no título da aba. Depois do login, o nome/logo vêm das
// configurações da organização do usuário (getOrganizationSettings).
//
// Como a organização é descoberta:
//   1. domínio personalizado cadastrado (organizations.custom_domain), ou
//   2. subdomínio: se NEXT_PUBLIC_BASE_DOMAIN=seuproduto.com.br, então
//      cliente.seuproduto.com.br -> slug "cliente", ou
//   3. se existir só UMA organização ativa (instalação de cliente único,
//      como o Dom Bosco hoje), ela é usada.
// Se nada casar, devolve null e a tela cai no visual neutro do produto.
export type Branding = {
  organization_id: string;
  company_name: string;
  logo_path: string | null;
  brand_color: string | null;
};

export { PRODUCT_NAME };

export const getTenantBranding = cache(async (demoSlug?: string): Promise<Branding | null> => {
  try {
    const h = await headers();
    const host = (h.get('x-forwarded-host') ?? h.get('host') ?? '').split(':')[0].toLowerCase();
    const base = process.env.NEXT_PUBLIC_BASE_DOMAIN?.toLowerCase();

    // Modo demonstração: permite escolher a instituição por ?instituicao=slug,
    // para mostrar vários clientes num só endereço. Só vale com DEMO_MODE=true.
    let slug: string | null = demoSlug ?? null;
    if (!slug && base && host.endsWith(`.${base}`)) {
      const prefix = host.slice(0, -(base.length + 1));
      if (prefix && !prefix.includes('.')) slug = prefix;
    }

    const supabase = await createClient();
    const { data } = await supabase.rpc('get_public_branding', { p_host: host || null, p_slug: slug });
    return ((data as Branding[] | null)?.[0]) ?? null;
  } catch {
    return null;
  }
});
