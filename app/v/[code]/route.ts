import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { shortToUuid } from '@/lib/utils/short-id';

// Endereço curto do QR Code das etiquetas: /v/<código do item>.
// Descobre o projeto do item e leva para a página pública de verificação (somente leitura),
// a mesma que o QR antigo (/verificar/<projeto>#item-<item>) já abria, agora sempre no topo.
export async function GET(request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const itemId = shortToUuid(code);
  const home = new URL('/', request.url);
  if (!itemId) return NextResponse.redirect(home);

  try {
    const admin = createAdminClient();
    const { data } = await admin.from('budget_items').select('project_id').eq('id', itemId).maybeSingle();
    if (!data?.project_id) return NextResponse.redirect(home);
    return NextResponse.redirect(new URL(`/verificar/${data.project_id}`, request.url));
  } catch {
    return NextResponse.redirect(home);
  }
}
