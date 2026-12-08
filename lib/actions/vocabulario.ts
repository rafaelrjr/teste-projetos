'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireAdminContext } from '@/lib/auth/require-admin';
import type { VocabItem, VocabKind } from '@/lib/vocabulary';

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
    if (error) return { error: error.code === '23505' ? 'Já existe uma fonte com esse nome.' : error.message };
  } else if (kind === 'project_status') {
    const { data: last } = await supabase.from('project_statuses').select('sort_order').order('sort_order', { ascending: false }).limit(1).maybeSingle();
    const { error } = await supabase.from('project_statuses').insert({ name: label, sort_order: (last?.sort_order ?? 0) + 1 });
    if (error) return { error: error.code === '23505' ? 'Já existe um status com esse nome.' : error.message };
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
    if (error) return { error: error.message };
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
  const { error } = await supabase.from(table).update({ [column]: label }).eq('id', id);
  if (error) return { error: error.code === '23505' ? 'Já existe um item com esse nome.' : error.message };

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
  const { error } = await supabase.from(table).update({ active }).eq('id', id);
  if (error) return { error: error.message };

  revalidatePath('/configuracoes');
  revalidatePath('/projetos', 'layout');
  return { message: active ? 'Item reativado.' : 'Item desativado.' };
}
