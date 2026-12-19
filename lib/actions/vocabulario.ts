'use server';

import { friendlyError } from '@/lib/utils/errors';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireAdminContext } from '@/lib/auth/require-admin';
import type { VocabItem, VocabKind } from '@/lib/vocabulary';
import { isTemplateKey } from '@/lib/utils/report-templates';

// Todas as listas de opções da organização de quem está logado (a RLS filtra).
export async function getVocabulary(): Promise<VocabItem[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('vocabulary_items')
    .select('id, kind, key, label, sort_order, active')
    .order('sort_order')
    .order('label');
  return (data ?? []) as VocabItem[];
}

export type VocabResult = { error?: string; message?: string };

// Fontes de recurso e status são tabelas próprias (os projetos apontam para elas por ID).
export type ListKind = VocabKind | 'funding_source' | 'project_status';

function slugify(label: string) {
  return (
    label
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) || 'item'
  );
}

export async function addListItem(kind: ListKind, labelRaw: string): Promise<VocabResult> {
  try {
    await requireAdminContext();
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Não autorizado.' };
  }
  const label = labelRaw.trim();
  if (!label) return { error: 'Informe o nome do item.' };
  if (label.length > 80) return { error: 'O nome pode ter no máximo 80 caracteres.' };

  const supabase = await createClient();

  if (kind === 'funding_source') {
    const { error } = await supabase.from('funding_sources').insert({ name: label });
    if (error) return { error: error.code === '23505' ? 'Já existe uma fonte com esse nome.' : friendlyError(error) };
  } else if (kind === 'project_status') {
    const { data: last } = await supabase.from('project_statuses').select('sort_order').order('sort_order', { ascending: false }).limit(1).maybeSingle();
    const { error } = await supabase.from('project_statuses').insert({ name: label, sort_order: (last?.sort_order ?? 0) + 1 });
    if (error) return { error: error.code === '23505' ? 'Já existe um status com esse nome.' : friendlyError(error) };
  } else {
    const { data: existing } = await supabase.from('vocabulary_items').select('key, sort_order, label').eq('kind', kind);
    const rows = existing ?? [];
    if (rows.some((r) => r.label.toLowerCase() === label.toLowerCase())) return { error: 'Já existe um item com esse nome.' };
    const used = new Set(rows.map((r) => r.key));
    const base = slugify(label);
    let key = base;
    for (let n = 2; used.has(key); n++) key = `${base}_${n}`;
    const sort = Math.max(0, ...rows.map((r) => r.sort_order)) + 1;
    const { error } = await supabase.from('vocabulary_items').insert({ kind, key, label, sort_order: sort });
    if (error) return { error: friendlyError(error) };
  }

  revalidatePath('/configuracoes');
  revalidatePath('/projetos', 'layout');
  return { message: 'Item adicionado.' };
}

export async function renameListItem(kind: ListKind, id: string, labelRaw: string): Promise<VocabResult> {
  try {
    await requireAdminContext();
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Não autorizado.' };
  }
  const label = labelRaw.trim();
  if (!label) return { error: 'Informe o nome do item.' };
  if (label.length > 80) return { error: 'O nome pode ter no máximo 80 caracteres.' };

  const supabase = await createClient();
  const table = kind === 'funding_source' ? 'funding_sources' : kind === 'project_status' ? 'project_statuses' : 'vocabulary_items';
  const column = table === 'vocabulary_items' ? 'label' : 'name';
  // Nome repetido (sem diferenciar maiúsculas) deixaria dois itens iguais nas listas.
  let sameKind: string | null = null;
  if (table === 'vocabulary_items') {
    const { data: row } = await supabase.from('vocabulary_items').select('kind').eq('id', id).maybeSingle();
    sameKind = row?.kind ?? null;
  }
  let dupQuery = supabase.from(table).select('id').neq('id', id).ilike(column, label.replace(/[%_]/g, '\\$&'));
  if (sameKind) dupQuery = dupQuery.eq('kind', sameKind);
  const { data: dup } = await dupQuery.limit(1);
  if (dup && dup.length > 0) return { error: 'Já existe um item com esse nome.' };

  const { error } = await supabase.from(table).update({ [column]: label }).eq('id', id);
  if (error) return { error: error.code === '23505' ? 'Já existe um item com esse nome.' : friendlyError(error) };

  revalidatePath('/configuracoes');
  revalidatePath('/projetos', 'layout');
  return { message: 'Nome atualizado.' };
}

// Itens não são apagados (projetos antigos podem usá-los) — só desativados:
// somem dos formulários, mas continuam aparecendo onde já foram usados.
export async function setListItemActive(kind: ListKind, id: string, active: boolean): Promise<VocabResult> {
  try {
    await requireAdminContext();
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Não autorizado.' };
  }
  const supabase = await createClient();
  const table = kind === 'funding_source' ? 'funding_sources' : kind === 'project_status' ? 'project_statuses' : 'vocabulary_items';
  // Não deixa a lista ficar sem nenhuma opção ativa (os formulários ficariam vazios).
  if (!active) {
    const cols = table === 'vocabulary_items' ? 'kind' : 'id';
    const { data: row } = await supabase.from(table).select(cols).eq('id', id).maybeSingle();
    let othersQuery = supabase.from(table).select('id', { count: 'exact', head: true }).neq('id', id).eq('active', true);
    const kind = (row as { kind?: string } | null)?.kind;
    if (table === 'vocabulary_items' && kind) othersQuery = othersQuery.eq('kind', kind);
    const { count } = await othersQuery;
    if ((count ?? 0) === 0) return { error: 'A lista precisa ter ao menos um item ativo.' };
  }

  const { error } = await supabase.from(table).update({ active }).eq('id', id);
  if (error) return { error: friendlyError(error) };

  revalidatePath('/configuracoes');
  revalidatePath('/projetos', 'layout');
  return { message: active ? 'Item reativado.' : 'Item desativado.' };
}

// Quantos registros usam este item hoje (para avisar antes de desativar).
export async function countListItemUsage(kind: ListKind, id: string): Promise<number> {
  try {
    await requireAdminContext();
  } catch {
    return 0;
  }
  const supabase = await createClient();
  const head = { count: 'exact' as const, head: true };

  if (kind === 'funding_source') {
    const { count } = await supabase.from('projects').select('id', head).eq('funding_source_id', id);
    return count ?? 0;
  }
  if (kind === 'project_status') {
    const { count } = await supabase.from('projects').select('id', head).eq('status_id', id);
    return count ?? 0;
  }
  const { data: item } = await supabase.from('vocabulary_items').select('key').eq('id', id).maybeSingle();
  if (!item) return 0;
  const target: Record<string, [string, string]> = {
    term_type: ['projects', 'term_type'],
    budget_category: ['budget_items', 'category'],
    document_type: ['project_documents', 'doc_type'],
    supplier_document_type: ['supplier_documents', 'doc_type'],
  };
  if (kind === 'project_field') {
    if (!/^[a-z0-9_]+$/.test(item.key)) return 0;
    const { count } = await supabase.from('projects').select('id', head).neq(`custom_values->>${item.key}`, '');
    return count ?? 0;
  }
  const t = target[kind];
  if (!t) return 0;
  const { count } = await supabase.from(t[0]).select('id', head).eq(t[1], item.key);
  return count ?? 0;
}

// Modelo de prestação de contas da fonte de recurso ('' = automático).
export async function setFundingReportTemplate(id: string, template: string): Promise<VocabResult> {
  try {
    await requireAdminContext();
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Não autorizado.' };
  }
  if (template !== '' && !isTemplateKey(template)) return { error: 'Modelo inválido.' };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('funding_sources')
    .update({ report_template: template === '' ? null : template })
    .eq('id', id)
    .select('id');
  if (error) return { error: friendlyError(error) };
  if (!data || data.length === 0) return { error: 'Fonte não encontrada.' };
  revalidatePath('/configuracoes');
  return {};
}

// Marca o que o status significa: encerra o projeto (some dos alertas) e/ou conta como "em execução".
export async function setStatusFlags(id: string, flags: { is_closed?: boolean; is_running?: boolean }): Promise<VocabResult> {
  try {
    await requireAdminContext();
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Não autorizado.' };
  }
  const patch: Record<string, boolean> = {};
  if (typeof flags.is_closed === 'boolean') patch.is_closed = flags.is_closed;
  if (typeof flags.is_running === 'boolean') patch.is_running = flags.is_running;
  if (patch.is_closed && patch.is_running) return { error: 'Um status não pode ser ao mesmo tempo encerrado e em execução.' };
  if (patch.is_closed) patch.is_running = false;
  if (patch.is_running) patch.is_closed = false;
  if (Object.keys(patch).length === 0) return {};
  const supabase = await createClient();
  const { data, error } = await supabase.from('project_statuses').update(patch).eq('id', id).select('id');
  if (error) return { error: friendlyError(error) };
  if (!data || data.length === 0) return { error: 'Status não encontrado.' };
  revalidatePath('/configuracoes');
  revalidatePath('/dashboard');
  return {};
}
