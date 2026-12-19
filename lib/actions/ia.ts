'use server';

import { friendlyError } from '@/lib/utils/errors';
import { normalizeCandidates } from '@/lib/ai/normalize';
import { reserveAiUse, AI_FILE_LIMIT_BYTES } from '@/lib/ai/usage';
import { currentUserIsStaff } from '@/lib/auth/is-staff';
import { createClient } from '@/lib/supabase/server';
import { getGeminiModel, parseJsonResponse, generateContentWithRetry, friendlyAiError } from '@/lib/ai/gemini';
import { revalidatePath } from 'next/cache';
import { getInstitutionDescription } from '@/lib/ai/institution';

const BUCKET = 'project-documents';

export type RequirementCandidate = {
  description: string;
  category: 'permitido' | 'proibido' | 'obrigatorio' | 'prazo' | 'informativo';
  source_reference: string | null;
};

export type AnalysisState = {
  candidates?: RequirementCandidate[];
  error?: string;
};

const EXTRACTION_PROMPT = (institution: string) => `Você é um assistente que ajuda ${institution} a entender as regras de um edital, termo de fomento, termo de colaboração ou termo de referência.

Leia o documento anexado e extraia as REGRAS DE CONFORMIDADE relevantes para execução do projeto e prestação de contas — por exemplo: o que pode ou não ser comprado (bens permanentes x custeio), prazos de execução e de prestação de contas, exigências documentais (orçamentos, CND, extrato bancário, identificação patrimonial), obrigatoriedade de conta bancária específica, limites de valor por categoria, e qualquer outra exigência formal clara no texto.

REGRAS IMPORTANTES:
- Baseie-se APENAS no que está escrito no documento. NUNCA invente regras, valores, prazos ou exigências que não estejam explicitamente no texto.
- Cada regra deve ser curta e objetiva (uma frase).
- Sempre que possível, cite a origem (número do item, cláusula ou seção) em "source_reference".
- Se não conseguir identificar a origem exata, deixe "source_reference" como null — não invente uma localização.
- category deve ser exatamente um destes valores: "permitido", "proibido", "obrigatorio", "prazo", "informativo".
- Se o documento não tiver regras de conformidade claras, retorne um array vazio.

Responda APENAS com um array JSON válido, sem nenhum texto antes ou depois, no formato:
[{"description": "...", "category": "...", "source_reference": "..." ou null}]`;

export async function analyzeDocumentWithAI(documentId: string): Promise<AnalysisState> {
  if (!(await currentUserIsStaff())) {
    return { error: 'Seu perfil não permite usar a análise com IA. Peça ao administrador ou gestor.' };
  }
  const supabase = await createClient();

  const { data: doc, error: docError } = await supabase
    .from('project_documents')
    .select('file_path, file_name')
    .eq('id', documentId)
    .single();

  if (docError || !doc) return { error: 'Documento não encontrado.' };

  if (!doc.file_path.toLowerCase().match(/\.pdf$/) && !doc.file_name.toLowerCase().endsWith('.pdf')) {
    return { error: 'Nesta fase, a análise por IA funciona apenas com arquivos PDF.' };
  }

  const { data: fileBlob, error: downloadError } = await supabase.storage.from(BUCKET).download(doc.file_path);
  if (downloadError || !fileBlob) return { error: 'Não foi possível baixar o arquivo para análise.' };

  if (fileBlob.size > AI_FILE_LIMIT_BYTES) return { error: 'O PDF é grande demais para a análise (limite de 20 MB).' };

  const usage = await reserveAiUse('analise');
  if (usage.error) return { error: usage.error };

  const arrayBuffer = await fileBlob.arrayBuffer();
  const base64 = Buffer.from(arrayBuffer).toString('base64');

  try {
    const model = getGeminiModel();
    const result = await generateContentWithRetry(model, [
      { inlineData: { mimeType: 'application/pdf', data: base64 } },
      { text: EXTRACTION_PROMPT(await getInstitutionDescription(supabase)) },
    ]);

    const text = result.response.text();
    const rawCandidates = parseJsonResponse<unknown>(text);
    if (!Array.isArray(rawCandidates)) {
      return { error: 'A IA retornou um formato inesperado. Tente novamente.' };
    }
    const candidates = normalizeCandidates(rawCandidates);

    return { candidates };
  } catch (err) {
    return { error: friendlyAiError(err) };
  }
}

export async function saveSelectedRequirements(
  projectId: string,
  documentId: string,
  selected: RequirementCandidate[]
): Promise<{ error?: string; message?: string }> {
  if (!(await currentUserIsStaff())) {
    return { error: 'Seu perfil não permite alterar este projeto. Peça ao administrador ou gestor da sua instituição.' };
  }
  selected = normalizeCandidates(selected);
  if (selected.length === 0) return { error: 'Selecione ao menos um item para salvar.' };

  const supabase = await createClient();

  const rows = selected.map((c) => ({
    project_id: projectId,
    source_document_id: documentId,
    source_reference: c.source_reference,
    description: c.description,
    category: c.category,
    status: 'pendente' as const,
    created_manually: false,
  }));

  const { error } = await supabase.from('project_requirements').insert(rows);
  if (error) return { error: `Erro ao salvar requisitos: ${friendlyError(error)}` };

  revalidatePath(`/projetos/${projectId}`);
  return { message: `${selected.length} requisito(s) salvos.` };
}
