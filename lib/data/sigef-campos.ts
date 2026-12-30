import { createClient } from '@/lib/supabase/server';
import type { SigefExtras } from '@/lib/utils/sigef-campos';

// Devolve null enquanto o SQL desta atualização não tiver sido rodado.
export async function getSigefExtras(projectId: string): Promise<SigefExtras | null> {
  const supabase = await createClient();
  const [project, items, goals] = await Promise.all([
    supabase.from('projects').select('counterpart_value, counterpart_financial, counterpart_goods').eq('id', projectId).maybeSingle(),
    supabase.from('budget_items').select('id, item_name, category, expense_type, resource_source, budget_code').eq('project_id', projectId).order('item_name'),
    supabase.from('project_goals').select('id, number, description, steps').eq('project_id', projectId).order('number'),
  ]);
  if (project.error || items.error || goals.error || !project.data) return null;
  return { project: project.data, items: items.data ?? [], goals: goals.data ?? [] } as SigefExtras;
}
