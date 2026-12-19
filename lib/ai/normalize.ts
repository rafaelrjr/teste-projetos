// A resposta da IA (e o que o navegador devolve ao salvar) nunca é confiada
// como veio: aqui tudo é conferido e limpo antes de usar ou gravar.
import type { ProjectDraft, PlanoAplicacaoItem } from '@/lib/actions/gerador-projeto';
import type { RequirementCandidate } from '@/lib/actions/ia';

const str = (v: unknown, max: number, fallback = ''): string =>
  typeof v === 'string' ? v.trim().slice(0, max) : fallback;

const strList = (v: unknown, maxItems = 30, maxLen = 600): string[] =>
  Array.isArray(v) ? v.map((x) => str(x, maxLen)).filter(Boolean).slice(0, maxItems) : [];

const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
};

const isoDate = (v: unknown): string | null => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v ? null : v;
};

export function normalizeDraft(raw: unknown): ProjectDraft | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const titulo = str(r.titulo, 300);
  if (!titulo) return null;

  const plano: PlanoAplicacaoItem[] = (Array.isArray(r.plano_aplicacao) ? r.plano_aplicacao : [])
    .map((i): PlanoAplicacaoItem | null => {
      const it = (i ?? {}) as Record<string, unknown>;
      const quantidade = num(it.quantidade);
      const valor = num(it.valor_unitario);
      const item = str(it.item, 200);
      if (!item || !(quantidade > 0) || !(valor >= 0) || quantidade > 1_000_000 || valor > 9_999_999_999) return null;
      return { item, categoria: str(it.categoria, 60, 'outro'), quantidade, valor_unitario: valor };
    })
    .filter((x): x is PlanoAplicacaoItem => x !== null)
    .slice(0, 60);

  let inicio = isoDate(r.data_inicio_execucao);
  let fim = isoDate(r.data_fim_execucao);
  if (inicio && fim && fim < inicio) fim = null;

  return {
    titulo,
    data_inicio_execucao: inicio,
    data_fim_execucao: fim,
    objeto: str(r.objeto, 3000),
    descricao_realidade: str(r.descricao_realidade, 5000),
    justificativa: str(r.justificativa, 5000),
    objetivo_geral: str(r.objetivo_geral, 2000),
    objetivos_especificos: strList(r.objetivos_especificos),
    metas: strList(r.metas),
    indicadores: strList(r.indicadores),
    execucao_cumprimento_metas: str(r.execucao_cumprimento_metas, 5000),
    afericao_cumprimento_metas: str(r.afericao_cumprimento_metas, 5000),
    plano_aplicacao: plano,
    cronograma_desembolso: str(r.cronograma_desembolso, 5000),
  };
}

const CATEGORIES = ['permitido', 'proibido', 'obrigatorio', 'prazo', 'informativo'] as const;

export function normalizeCandidates(raw: unknown, max = 80): RequirementCandidate[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((c): RequirementCandidate | null => {
      const o = (c ?? {}) as Record<string, unknown>;
      const description = str(o.description, 1500);
      const category = CATEGORIES.find((x) => x === o.category);
      if (!description || !category) return null;
      const ref = str(o.source_reference, 200);
      return { description, category, source_reference: ref || null };
    })
    .filter((x): x is RequirementCandidate => x !== null)
    .slice(0, max);
}
