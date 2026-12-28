// Consulta separada do projeto: antes de rodar o SQL, a tela continua abrindo (lista vazia).
import { createClient } from '@/lib/supabase/server';
import type { YieldEntry } from '@/lib/utils/yields';

export async function getProjectYields(projectId: string): Promise<YieldEntry[]> {
  const supabase = await createClient();
  const { data } = await supabase.from('project_yields').select('*').eq('project_id', projectId).order('movement_date');
  return (data ?? []) as YieldEntry[];
}
