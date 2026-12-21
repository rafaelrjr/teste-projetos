'use server';

import { currentUserIsStaff } from '@/lib/auth/is-staff';
import { createClient } from '@/lib/supabase/server';
import { reserveAiUse } from '@/lib/ai/usage';
import { getGeminiModel, generateContentWithRetry, friendlyAiError } from '@/lib/ai/gemini';
import { getInstitutionDescription } from '@/lib/ai/institution';

const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

type Input = { projectId: string; doc: string; field: string; currentText: string };

// Sugere (ou melhora) o texto de um campo da prestação de contas, usando SOMENTE os dados
// já lançados no projeto. O usuário revisa e edita antes de imprimir.
export async function suggestReportText(input: Input): Promise<{ text?: string; error?: string }> {
  if (!(await currentUserIsStaff())) return { error: 'Seu perfil não permite usar a IA. Peça ao administrador ou gestor.' };
  if (!input.projectId || !input.field) return { error: 'Campo não identificado.' };

  const supabase = await createClient();
  const { data: p, error } = await supabase
    .from('projects')
    .select('title, object, term_number, process_number, granting_partner, start_date, end_date, approved_value, counterpart_value, funding_sources(name), budget_items(item_name, quantity_planned, quantity_executed, total_value_executed), invoices(value, supplier_name), project_photos(caption)')
    .eq('id', input.projectId)
    .single();
  if (error || !p) return { error: 'Projeto não encontrado.' };

  const usage = await reserveAiUse('prestacao');
  if (usage.error) return { error: usage.error };

  const items = (p.budget_items ?? []) as { item_name: string; quantity_planned: number; quantity_executed: number; total_value_executed: number }[];
  const invoices = (p.invoices ?? []) as { value: number; supplier_name: string }[];
  const captions = ((p.project_photos ?? []) as { caption: string | null }[]).map((f) => f.caption).filter(Boolean) as string[];
  const fs = p.funding_sources as { name: string } | { name: string }[] | null;
  const fundingName = Array.isArray(fs) ? fs[0]?.name : fs?.name;
  const spent = invoices.reduce((s, i) => s + Number(i.value), 0);

  const dados = [
    `Título: ${p.title}`,
    p.object ? `Objeto: ${p.object}` : null,
    fundingName ? `Fonte de recurso: ${fundingName}` : null,
    p.granting_partner ? `Concedente/parceiro: ${p.granting_partner}` : null,
    p.term_number ? `Instrumento nº ${p.term_number}` : null,
    p.process_number ? `Processo nº ${p.process_number}` : null,
    p.start_date || p.end_date ? `Período: ${p.start_date ?? '?'} a ${p.end_date ?? '?'}` : null,
    `Valor aprovado: ${money(Number(p.approved_value ?? 0))}; contrapartida: ${money(Number(p.counterpart_value ?? 0))}; gasto lançado: ${money(spent)} em ${invoices.length} nota(s) fiscal(is)`,
    items.length
      ? 'Itens do orçamento (previsto → adquirido): ' +
        items.map((i) => `${i.item_name} (${i.quantity_planned} → ${i.quantity_executed}; ${money(Number(i.total_value_executed ?? 0))})`).join('; ')
      : null,
    captions.length ? 'Legendas das fotos: ' + captions.slice(0, 20).join('; ') : null,
  ]
    .filter(Boolean)
    .join('\n');

  const institution = await getInstitutionDescription(supabase);
  const prompt = `Você ajuda ${institution} a escrever documentos de prestação de contas de recursos públicos ou privados.

Documento: "${input.doc}"
Campo a preencher: "${input.field}"
${input.currentText ? `Texto já escrito pelo usuário (melhore, corrija e complete mantendo o sentido):\n${input.currentText}\n` : 'O campo está vazio: escreva uma proposta de texto.'}

DADOS DO PROJETO (única fonte de fatos):
${dados}

REGRAS:
- Escreva em português do Brasil, tom formal e objetivo, em nome da instituição (primeira pessoa do plural quando couber).
- Use APENAS os dados acima. NUNCA invente números, nomes, datas, quantidade de beneficiários, resultados ou depoimentos.
- Quando faltar informação que o campo exige, deixe um marcador no formato [PREENCHER: o que falta] para o usuário completar.
- Texto corrido, sem títulos, sem markdown, sem asteriscos, no tamanho adequado ao campo (de 1 a 3 parágrafos curtos).
- Responda somente com o texto do campo.`;

  try {
    const result = await generateContentWithRetry(getGeminiModel(), [{ text: prompt }]);
    const text = result.response
      .text()
      .replace(/\*\*/g, '')
      .replace(/^#+\s*/gm, '')
      .trim();
    if (!text) return { error: 'A IA não devolveu texto. Tente novamente.' };
    return { text };
  } catch (err) {
    return { error: friendlyAiError(err) };
  }
}
