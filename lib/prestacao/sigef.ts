// Prestação de contas SIGEF/SC: etapas, checklist oficial da instituição (Termo de Fomento e de
// Colaboração, CGE/SC) e dados guardados. Sem banco aqui.
export type Stage = 'parcial' | 'final';
export const STAGES: Stage[] = ['parcial', 'final'];
export const STAGE_LABEL: Record<Stage, string> = { parcial: 'Parcial', final: 'Final' };
export const isStage = (v: unknown): v is Stage => v === 'parcial' || v === 'final';

export type Answer = 'na' | 'sim' | 'nao';
export const ANSWER_LABEL: Record<Answer, string> = { na: 'Não se aplica', sim: 'Sim', nao: 'Não' };

// De onde o sistema consegue puxar o que já existe para o item.
export type Source = 'relatorio' | 'despesas' | 'pagamentos' | 'corrente' | 'aplicacao' | 'bens' | 'fotos' | 'devolucoes';
export type SigefItem = { no: number; label: string; source?: Source };

export const CHECKLIST: Record<Stage, SigefItem[]> = {
  parcial: [
    { no: 1, label: 'Relatório parcial de execução do objeto, assinado pelo dirigente máximo, com atividades, metas propostas x resultados e justificativa das metas não atingidas', source: 'relatorio' },
    { no: 2, label: 'Balancete de prestação de contas emitido pelo SIGEF, assinado pelo dirigente máximo e pelo tesoureiro' },
    { no: 3, label: 'Comprovantes das despesas realizadas, com atestado de recebimento firmado pelo responsável', source: 'despesas' },
    { no: 4, label: 'Cópia dos comprovantes de pagamentos realizados', source: 'pagamentos' },
    { no: 5, label: 'Extrato da conta corrente, com a movimentação completa do período', source: 'corrente' },
    { no: 6, label: 'Extrato da aplicação financeira, com a movimentação completa do período', source: 'aplicacao' },
    { no: 7, label: 'Contratos, se houver' },
    { no: 8, label: 'Contratos de locação e memorial descritivo (estruturas, equipamentos, imóveis ou materiais locados)' },
    { no: 9, label: 'Demonstrativo detalhado das horas técnicas (assessoria, consultoria, capacitação, eventos, segurança e vigilância)' },
    { no: 10, label: 'Folha de pagamento, no caso de despesas com pessoal' },
    { no: 11, label: 'Comprovação do recolhimento da GPS e do FGTS (GFIP), no caso de despesas com pessoal' },
    { no: 12, label: 'ART de execução e fiscalização, no caso de obras' },
    { no: 13, label: 'Laudo técnico de cada medição, assinado pelo engenheiro responsável, no caso de obras' },
    { no: 14, label: 'Relação dos bens permanentes adquiridos, produzidos ou transformados, com a localização', source: 'bens' },
    { no: 15, label: 'Comprovantes de pagamento dos encargos tributários e sociais de obras e serviços, quando houver' },
    { no: 16, label: 'Cópia de obra intelectual ou artística em formato digital, quando for o caso' },
    { no: 17, label: 'Termo de doação ou relação dos beneficiados, com registros, quando o objeto prevê doação' },
    { no: 18, label: 'Fotografias dos bens permanentes adquiridos, das obras e benfeitorias', source: 'fotos' },
    { no: 19, label: 'Relação dos participantes com assinaturas e dados do palestrante (cursos, palestras, seminários)' },
    { no: 20, label: 'Certificado de propriedade, no caso de aquisição ou conserto de veículo' },
    { no: 21, label: 'Relatório de abastecimento de combustível (placa, hodômetro, data, quantidade e valores)' },
    { no: 22, label: 'Relação dos passageiros fornecida pela empresa, no caso de locação de veículo para transporte' },
    { no: 23, label: 'Memorial descritivo da campanha de publicidade' },
    { no: 24, label: 'Autorização de divulgação e/ou contrato de publicidade' },
    { no: 25, label: 'Exemplar do material impresso, no caso de publicidade escrita' },
    { no: 26, label: 'Cópia do áudio ou vídeo veiculado e comprovante da emissora, no caso de rádio ou TV' },
    { no: 27, label: 'Tabela oficial de preços do veículo de divulgação e procedência dos valores' },
    { no: 28, label: 'Comprovante de recolhimento do saldo de recursos, quando houver', source: 'devolucoes' },
    { no: 29, label: 'Comprovante de qualificação profissional de pessoa física em serviço regulamentado' },
    { no: 30, label: 'Outros documentos comprobatórios do cumprimento do objeto, como fotos e vídeos', source: 'fotos' },
    { no: 31, label: 'Memória de cálculo do rateio de custos indiretos e de equipe não exclusiva' },
    { no: 32, label: 'Outros documentos necessários ou exigidos no termo celebrado' },
  ],
  final: [
    { no: 1, label: 'Relatório de execução do objeto e relatório de execução financeira consolidados', source: 'relatorio' },
    { no: 2, label: 'Comprovante de devolução dos bens remanescentes, quando exigida', source: 'devolucoes' },
    { no: 3, label: 'Demonstrativo de resultados assinado por contabilista, quando houver ingresso, taxa de inscrição ou outros recursos' },
    { no: 4, label: 'Outros documentos necessários à comprovação da aplicação dos recursos ou exigidos no termo' },
  ],
};

export type Filing = { stage: Stage; period_start: string | null; period_end: string | null; object_report: string | null };
export type FilingAnswer = { stage: Stage; item_no: number; answer: Answer | null };
export type FilingFile = { id: string; stage: Stage; item_no: number; file_path: string; file_name: string };
export type Asset = {
  id: string; budget_item_id: string | null; name: string; quantity: number | string; unit: string | null;
  destination: string | null; proof: string | null; place_name: string | null; cep: string | null; address: string | null;
  address_number: string | null; complement: string | null; district: string | null; city: string | null; uf: string | null;
};
export const DESTINATIONS = ['Bem doado ao beneficiário', 'Bem devolvido ao concedente', 'Outra destinação'];

export function assetPlace(a: Asset): string {
  const street = [a.address, a.address_number, a.complement].filter(Boolean).join(', ');
  const town = [a.district, [a.city, a.uf].filter(Boolean).join('/'), a.cep ? `CEP ${a.cep}` : null].filter(Boolean).join(' - ');
  return [a.place_name, street, town].filter(Boolean).join(' — ');
}

// Dentro do período informado (sem período, entra tudo; sem data, também, para nada sumir).
export function inPeriod(date: string | null | undefined, start: string | null | undefined, end: string | null | undefined): boolean {
  if (!date) return true;
  const d = date.slice(0, 10);
  return (!start || d >= start) && (!end || d <= end);
}
