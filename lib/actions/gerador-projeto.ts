'use server';

import { friendlyError } from '@/lib/utils/errors';
import { checkLimit } from '@/lib/billing/entitlements';
import { reserveAiUse, AI_FILE_LIMIT_BYTES, AI_MAX_FILES } from '@/lib/ai/usage';
import { currentUserIsStaff } from '@/lib/auth/is-staff';
import { createClient } from '@/lib/supabase/server';
import { getGeminiModel, parseJsonResponse, generateContentWithRetry, friendlyAiError } from '@/lib/ai/gemini';
import { normalizeDraft } from '@/lib/ai/normalize';
import { getInstitutionDescription } from '@/lib/ai/institution';
import { getVocabulary } from '@/lib/actions/vocabulario';

export type PlanoAplicacaoItem = {
  item: string;
  categoria: string; // chave de uma categoria cadastrada em Configurações > Vocabulários
  quantidade: number;
  valor_unitario: number;
};

export type ProjectDraft = {
  titulo: string;
  data_inicio_execucao: string | null; // YYYY-MM-DD ou null se não houver base para estimar
  data_fim_execucao: string | null;
  objeto: string;
  descricao_realidade: string;
  justificativa: string;
  objetivo_geral: string;
  objetivos_especificos: string[];
  metas: string[];
  indicadores: string[];
  execucao_cumprimento_metas: string; // como a execução/cumprimento das metas vai acontecer
  afericao_cumprimento_metas: string; // método de aferição do cumprimento
  plano_aplicacao: PlanoAplicacaoItem[]; // itens de despesa sugeridos
  cronograma_desembolso: string;
};

export type GenerateDraftState = {
  draft?: ProjectDraft;
  warnings?: string[];
  error?: string;
};

const GENERATOR_PROMPT = (directives: {
  valorDisponivel: string;
  objetivo: string;
  prioridades: string;
  quantidadeAproximada: string;
  publicoBeneficiado: string;
}, institution: string, categoryOptions: string) => `Você é um assistente que ajuda ${institution} a redigir um projeto completo para concorrer a um edital, termo de fomento/colaboração ou parceria privada.

Leia o(s) documento(s) anexado(s) (edital, lei, termo de referência etc.) e, com base neles e nas diretrizes abaixo fornecidas pelo usuário, escreva um RASCUNHO de projeto com TODOS os campos abaixo — essa estrutura é a exigida pela maioria dos editais de fomento no Brasil.

Diretrizes do usuário:
- Valor disponível: ${directives.valorDisponivel || 'não informado'}
- Objetivo pretendido: ${directives.objetivo || 'não informado'}
- Prioridades: ${directives.prioridades || 'não informado'}
- Quantidade aproximada de itens/equipamentos: ${directives.quantidadeAproximada || 'não informado'}
- Público beneficiado: ${directives.publicoBeneficiado || 'não informado'}

REGRAS IMPORTANTES:
- Baseie o conteúdo apenas no que está nos documentos e nas diretrizes acima. NÃO invente números, prazos ou exigências que não constem no material fornecido.
- Se o valor informado ou a quantidade pretendida parecer incompatível com o que o documento permite (categoria de despesa não permitida, valor acima do limite, prazo incompatível etc.), NÃO tente corrigir silenciosamente — em vez disso, escreva o rascunho da forma mais razoável possível E liste o problema em "warnings".
- Para "plano_aplicacao", sugira itens de despesa concretos e coerentes com o objetivo e o valor disponível informado (ex: equipamentos, materiais, serviços), cada um com categoria (use exatamente uma destas chaves: ${categoryOptions}), quantidade e valor unitário estimado. A soma aproximada dos itens não deve ultrapassar o valor disponível informado.
- Para "data_inicio_execucao" e "data_fim_execucao", só preencha se o documento indicar um prazo de execução claro (formato YYYY-MM-DD, usando a data de hoje como referência para o início se não houver data exata); caso não seja possível estimar com segurança, deixe null.
- Se não houver documento suficiente para preencher algum campo de texto com segurança, escreva um texto genérico indicando isso (ex: "A definir com base no edital") em vez de inventar.
- Escreva em português, tom formal e objetivo, adequado para um projeto institucional.

Responda APENAS com um objeto JSON válido, sem texto antes ou depois, exatamente neste formato:
{
  "draft": {
    "titulo": "...",
    "data_inicio_execucao": "YYYY-MM-DD" ou null,
    "data_fim_execucao": "YYYY-MM-DD" ou null,
    "objeto": "...",
    "descricao_realidade": "...",
    "justificativa": "...",
    "objetivo_geral": "...",
    "objetivos_especificos": ["...", "..."],
    "metas": ["...", "..."],
    "indicadores": ["...", "..."],
    "execucao_cumprimento_metas": "...",
    "afericao_cumprimento_metas": "...",
    "plano_aplicacao": [{"item": "...", "categoria": "permanente", "quantidade": 1, "valor_unitario": 0}],
    "cronograma_desembolso": "..."
  },
  "warnings": ["...", "..."]
}
Se não houver nenhuma inconsistência, "warnings" deve ser um array vazio.`;

export async function generateProjectDraft(
  _prevState: GenerateDraftState,
  formData: FormData
): Promise<GenerateDraftState> {
  if (!(await currentUserIsStaff())) {
    return { error: 'Seu perfil não permite gerar projetos com IA. Peça ao administrador ou gestor.' };
  }

  const files = formData.getAll('files') as File[];
  const validFiles = files.filter((f) => f && f.size > 0);

  if (validFiles.length === 0) {
    return { error: 'Anexe ao menos um documento (edital, termo de referência etc.) em PDF.' };
  }

  if (validFiles.length > AI_MAX_FILES) {
    return { error: `Envie no máximo ${AI_MAX_FILES} arquivos por vez.` };
  }
  if (validFiles.reduce((sum, f) => sum + f.size, 0) > AI_FILE_LIMIT_BYTES) {
    return { error: 'Os arquivos somam mais de 20 MB. Envie PDFs menores ou menos arquivos.' };
  }

  const usage = await reserveAiUse('gerador');
  if (usage.error) return { error: usage.error };

  const directives = {
    valorDisponivel: (formData.get('valor_disponivel') as string) || '',
    objetivo: (formData.get('objetivo') as string) || '',
    prioridades: (formData.get('prioridades') as string) || '',
    quantidadeAproximada: (formData.get('quantidade_aproximada') as string) || '',
    publicoBeneficiado: (formData.get('publico_beneficiado') as string) || '',
  };

  try {
    const parts: ({ inlineData: { mimeType: string; data: string } } | { text: string })[] = [];

    for (const file of validFiles) {
      if (!file.type.includes('pdf')) {
        return { error: `"${file.name}" não é um PDF. Nesta fase, o gerador só lê arquivos PDF.` };
      }
      const arrayBuffer = await file.arrayBuffer();
      const base64 = Buffer.from(arrayBuffer).toString('base64');
      parts.push({ inlineData: { mimeType: 'application/pdf', data: base64 } });
    }

    const supabaseForContext = await createClient();
    const institution = await getInstitutionDescription(supabaseForContext);
    const categories = (await getVocabulary()).filter((v) => v.kind === 'budget_category' && v.active);
    const categoryOptions = categories.length
      ? categories.map((c) => `"${c.key}" (${c.label})`).join(', ')
      : '"outro"';
    parts.push({ text: GENERATOR_PROMPT(directives, institution, categoryOptions) });

    const model = getGeminiModel();
    const result = await generateContentWithRetry(model, parts);
    const text = result.response.text();

    const parsed = parseJsonResponse<{ draft: unknown; warnings: unknown }>(text);
    const draft = normalizeDraft(parsed?.draft);
    if (!draft) return { error: 'A IA devolveu um rascunho incompleto. Tente novamente ou use outros documentos.' };
    const warnings = Array.isArray(parsed.warnings)
      ? parsed.warnings.filter((w): w is string => typeof w === 'string').map((w) => w.slice(0, 500)).slice(0, 20)
      : [];
    return { draft, warnings };
  } catch (err) {
    return { error: friendlyAiError(err) };
  }
}

function draftToMarkdown(draft: ProjectDraft): string {
  const planoTable = draft.plano_aplicacao
    .map((p) => `| ${p.item} | ${p.categoria} | ${p.quantidade} | R$ ${p.valor_unitario.toFixed(2)} |`)
    .join('\n');

  return `# ${draft.titulo}

## Vigência de execução (estimada)
${draft.data_inicio_execucao ?? 'A definir'} a ${draft.data_fim_execucao ?? 'a definir'}

## Objeto
${draft.objeto}

## Descrição da realidade
${draft.descricao_realidade}

## Justificativa
${draft.justificativa}

## Objetivo geral
${draft.objetivo_geral}

## Objetivos específicos
${draft.objetivos_especificos.map((o) => `- ${o}`).join('\n')}

## Metas
${draft.metas.map((m) => `- ${m}`).join('\n')}

## Indicadores
${draft.indicadores.map((i) => `- ${i}`).join('\n')}

## Execução e cumprimento das metas
${draft.execucao_cumprimento_metas}

## Aferição do cumprimento das metas
${draft.afericao_cumprimento_metas}

## Plano de aplicação (itens de despesa sugeridos)
| Item | Categoria | Quantidade | Valor unitário |
|---|---|---|---|
${planoTable}

## Cronograma de desembolso
${draft.cronograma_desembolso}
`;
}

export async function createProjectFromDraft(
  draft: ProjectDraft,
  warnings: string[],
  code: string,
  year: number,
  selectedBudgetItems: PlanoAplicacaoItem[]
): Promise<{ error?: string; projectId?: string }> {
  if (!(await currentUserIsStaff())) {
    return { error: 'Seu perfil não permite cadastrar projetos. Peça ao administrador ou gestor.' };
  }
  const projectLimit = await checkLimit('active_projects');
  if (projectLimit.error) return { error: projectLimit.error };
  // O rascunho vem do navegador: confere tudo de novo antes de gravar.
  const safeDraft = normalizeDraft(draft);
  if (!safeDraft) return { error: 'Rascunho inválido. Gere o projeto novamente.' };
  draft = safeDraft;
  code = (code ?? '').trim().slice(0, 50);
  if (!code) return { error: 'Informe o código do projeto.' };
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return { error: 'Ano inválido.' };
  warnings = (Array.isArray(warnings) ? warnings : []).filter((w) => typeof w === 'string').map((w) => w.slice(0, 500)).slice(0, 20);
  selectedBudgetItems = normalizeDraft({ ...safeDraft, plano_aplicacao: selectedBudgetItems })?.plano_aplicacao ?? [];
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Status inicial = o primeiro da lista da organização (por padrão "Em elaboração").
  const { data: elaborationStatus } = await supabase
    .from('project_statuses')
    .select('id')
    .eq('active', true)
    .order('sort_order')
    .limit(1)
    .maybeSingle();

  // A IA devolve a chave da categoria; se não existir na lista da organização, usa a primeira ativa.
  const validCategories = (await getVocabulary()).filter((v) => v.kind === 'budget_category' && v.active);
  const validKeys = new Set(validCategories.map((v) => v.key));
  const fallbackCategory = validKeys.has('outro') ? 'outro' : validCategories[0]?.key ?? 'outro';

  const { data: project, error } = await supabase
    .from('projects')
    .insert({
      code,
      title: draft.titulo,
      object: draft.objeto || draft.objetivo_geral,
      status_id: elaborationStatus?.id ?? null,
      year,
      start_date: draft.data_inicio_execucao,
      end_date: draft.data_fim_execucao,
      approved_value: 0,
      counterpart_value: 0,
      notes: 'Projeto criado a partir do gerador de IA. Revise todos os campos antes de submeter.',
      ai_draft: draftToMarkdown(draft),
      ai_draft_warnings: warnings,
      ai_draft_generated_at: new Date().toISOString(),
      created_by: user?.id ?? null,
    })
    .select('id')
    .single();

  if (error || !project) {
    return { error: `Erro ao criar projeto: ${friendlyError(error)}` };
  }

  if (selectedBudgetItems.length > 0) {
    const rows = selectedBudgetItems.map((item) => ({
      project_id: project.id,
      item_name: item.item,
      category: validKeys.has(item.categoria) ? item.categoria : fallbackCategory,
      quantity_planned: item.quantidade,
      unit_value_planned: item.valor_unitario,
    }));
    const { error: itemsError } = await supabase.from('budget_items').insert(rows);
    if (itemsError) {
      // O projeto já foi criado — não desfaz, só avisa que os itens não entraram.
      return {
        projectId: project.id,
        error: `Projeto criado, mas houve erro ao adicionar os itens de orçamento sugeridos: ${friendlyError(itemsError)}. Adicione-os manualmente na página do projeto.`,
      };
    }
  }

  return { projectId: project.id };
}
