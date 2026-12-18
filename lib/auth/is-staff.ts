import { createClient } from '@/lib/supabase/server';

// true se a pessoa logada é administradora ou gestora (as únicas que
// cadastram e editam dados; o colaborador só consulta).
export async function currentUserIsStaff(): Promise<boolean> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return false;
  const { data: profile } = await supabase
    .from('profiles')
    .select('role, active')
    .eq('id', user.id)
    .maybeSingle();
  return Boolean(profile?.active) && (profile?.role === 'admin' || profile?.role === 'gestor');
}
