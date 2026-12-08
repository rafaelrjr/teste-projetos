import { createClient } from '@/lib/supabase/server';

// Exige usuário logado, ativo e com papel de administrador. Devolve também a
// organização dele: toda ação que usa a chave de serviço (que ignora RLS)
// PRECISA filtrar por esse organizationId, senão um admin de uma instituição
// poderia mexer em dados de outra.
export async function requireAdminContext() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Não autenticado.');

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, active, organization_id')
    .eq('id', user.id)
    .single();

  if (!profile || !profile.active || profile.role !== 'admin') {
    throw new Error('Apenas administradores podem acessar esta função.');
  }

  return { supabase, userId: user.id, organizationId: profile.organization_id as string };
}
