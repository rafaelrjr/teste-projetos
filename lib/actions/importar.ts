'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { currentUserIsStaff } from '@/lib/auth/is-staff';
import { getEntitlements, getUsage } from '@/lib/billing/entitlements';
import { getVocabulary } from '@/lib/actions/vocabulario';
import { vocabOptions } from '@/lib/vocabulary';
import { friendlyError } from '@/lib/utils/errors';
import { normalize, parseDate, parseMoney, readRows } from '@/lib/utils/csv-projects';

export type ImportPreview = {
  error?: string;
  errors?: string[];
  projects?: { code: string; title: string; year: number; approved: number }[];
  imported?: number;
};

// Confere a planilha inteira e, se "save" e não houver nenhum erro, grava tudo de uma vez.
export async function importProjects(text: string, save: boolean): Promise<ImportPreview> {
  if (!(await currentUserIsStaff())) return { error: 'Seu perfil não permite cadastrar projetos.' };
  if (text.length > 500_000) return { error: 'Arquivo grande demais.' };
  const { rows, error } = readRows(text);
  if (error) return { error };

  const supabase = await createClient();
  const [{ data: funding }, { data: statuses }, { data: existing }, vocab, entitlements, usage, { data: auth }] = await Promise.all([
    supabase.from('funding_sources').select('id, name, active'),
    supabase.from('project_statuses').select('id, name, active, is_closed'),
    supabase.from('projects').select('code'),
    getVocabulary(),
    getEntitlements(),
    getUsage(),
    supabase.auth.getUser(),
  ]);
  const termTypes = vocabOptions(vocab, 'term_type');
  const used = new Set((existing ?? []).map((p) => normalize(p.code)));
  const errors: string[] = [];
  const records: Record<string, unknown>[] = [];
  let open = 0;

  for (const { line, values: v } of rows) {
    const problems: string[] = [];
    const code = v.code ?? '';
    const title = v.title ?? '';
    if (!code) problems.push('falta o código');
    else if (used.has(normalize(code))) problems.push(`o código ${code} já existe ou está repetido`);
    used.add(normalize(code));
    if (!title) problems.push('falta o título');
    else if (title.length > 300) problems.push('título com mais de 300 letras');
    const year = Number(v.year);
    if (!Number.isInteger(year) || year < 2000 || year > 2100) problems.push('ano inválido');
    const approved = parseMoney(v.approved_value ?? '');
    if (approved === null) problems.push('valor aprovado vazio ou inválido (se não souber, use 0)');
    const counterpart = v.counterpart_value ? parseMoney(v.counterpart_value) : 0;
    if (counterpart === null) problems.push('contrapartida inválida');

    const start = v.start_date ? parseDate(v.start_date) : null;
    const end = v.end_date ? parseDate(v.end_date) : null;
    if (v.start_date && !start) problems.push('início da vigência inválido (use dia/mês/ano)');
    if (v.end_date && !end) problems.push('fim da vigência inválido (use dia/mês/ano)');
    if (start && end && end < start) problems.push('o fim da vigência é antes do início');

    // Nomes da planilha precisam existir nas listas da instituição.
    const find = <T,>(list: T[], name: string | undefined, label: (t: T) => string, what: string): T | null => {
      if (!name) return null;
      const hit = list.find((t) => normalize(label(t)) === normalize(name)) ?? null;
      if (!hit) problems.push(`${what} "${name}" não existe. Use: ${list.map(label).join(', ') || 'nenhum cadastrado'}`);
      return hit;
    };
    const source = find((funding ?? []).filter((f) => f.active !== false), v.funding, (f) => f.name, 'a fonte');
    const status = find((statuses ?? []).filter((s) => s.active !== false), v.status, (s) => s.name, 'o status');
    const term = find(termTypes, v.term_type, (t) => t.label, 'o tipo de termo');

    if (problems.length) {
      errors.push(`Linha ${line}: ${problems.join('; ')}.`);
      continue;
    }
    if (!status?.is_closed) open++;
    records.push({
      code,
      title,
      year,
      approved_value: approved,
      counterpart_value: counterpart,
      object: v.object?.slice(0, 5000) || null,
      funding_source_id: source?.id ?? null,
      status_id: status?.id ?? null,
      term_type: term?.value ?? null,
      granting_partner: v.granting_partner || null,
      parliamentary_amendment_number: v.parliamentary_amendment_number || null,
      edital_number: v.edital_number || null,
      term_number: v.term_number || null,
      start_date: start,
      end_date: end,
      notes: v.notes?.slice(0, 5000) || null,
      created_by: auth.user?.id ?? null,
    });
  }

  const limit = entitlements?.limits.active_projects;
  if (limit != null && usage && usage.active_projects + open > limit) {
    errors.unshift(
      `Seu plano permite ${limit} projetos ativos e você já tem ${usage.active_projects}. A planilha acrescentaria ${open}.`
    );
  }

  const projects = records.map((r) => ({
    code: r.code as string,
    title: r.title as string,
    year: r.year as number,
    approved: r.approved_value as number,
  }));
  if (errors.length) return { errors: errors.slice(0, 30), projects };
  if (!save) return { projects };

  const { error: insertError } = await supabase.from('projects').insert(records);
  if (insertError) return { error: `Erro ao importar: ${friendlyError(insertError)} Nenhum projeto foi criado.` };
  revalidatePath('/projetos');
  revalidatePath('/dashboard');
  return { imported: records.length };
}
