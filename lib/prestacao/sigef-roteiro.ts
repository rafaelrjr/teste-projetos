// Roteiro da prestação de contas no SIGEF/SC: as abas na ordem da tela, com o que copiar.
import type { PortalGuideData } from '@/components/projetos/portal-guide';
import { CHECKLIST, type Asset, type FilingAnswer, type Stage } from '@/lib/prestacao/sigef';

const num = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 3 });

export function sigefPrestacaoGuide(stage: Stage, data: { termNumber: string; report: string; assets: Asset[]; answers: FilingAnswer[] }): PortalGuideData {
  const field = (label: string, text: string | null | undefined, required = false, hint?: string) => ({ label, text: text ?? '', required, hint });
  const manual = (label: string, hint: string) => ({ label, hint, manual: true, text: '' });
  const yes = CHECKLIST[stage].filter((i) => data.answers.some((a) => a.stage === stage && a.item_no === i.no && a.answer === 'sim'));

  const assets = data.assets.length
    ? data.assets.map((a, i) => ({
        section: `Aba Bens Permanentes: bem ${i + 1} de ${data.assets.length}`,
        fields: [
          field('Bem', a.name, true),
          field('Destinação Bem', a.destination, true, 'No SIGEF é uma lista.'),
          field('Comprovante Doação/Devolução', a.proof, true),
          field('Unidade Medida', a.unit),
          field('Quantidade', num(Number(a.quantity)), true),
          field('Nome Local', a.place_name, true),
          field('CEP', a.cep),
          field('Endereço', a.address),
          field('Número', a.address_number),
          field('Complemento', a.complement),
          field('Bairro', a.district),
          field('Município', a.city),
          field('UF', a.uf),
        ],
      }))
    : [{ section: 'Aba Bens Permanentes', fields: [manual('Sem bens na lista', 'Se o projeto comprou bens permanentes, use "Trazer do orçamento" no quadro de bens.')] }];

  const sections = [
    { section: 'Aba Identificação', fields: [field('Transferência (número da TR)', data.termNumber, true, 'Informe o ano e o número e busque pela lupa. Os outros campos vêm sozinhos.')] },
    ...assets,
    { section: 'Aba Produto', fields: [manual('Produtos', 'Só para bens produzidos ou construídos e serviços prestados à sociedade: tipo, nome, quantidade, unidade e destinação.')] },
    { section: 'Aba Doação', fields: [manual('Beneficiados', 'Só quando o projeto doa bens a pessoas.')] },
    { section: 'Aba Objeto', fields: [field('Relatório Cumprimento Objeto', data.report, true)] },
    {
      section: 'Aba Documentos',
      fields: [
        manual('Anexos', yes.length ? `Anexe os ${yes.length} itens marcados "Sim" no checklist: ${yes.map((i) => i.no).join(', ')}.` : 'Responda o checklist abaixo: os itens "Sim" são os que devem ser anexados.'),
        manual('Antes de enviar', 'Confira saldo e rendimentos a devolver, salve e encaminhe.'),
      ],
    },
  ];

  const missing = sections.flatMap((s) => s.fields.filter((f) => 'required' in f && f.required && !f.text.trim()).map((f) => f.label));
  return { key: `prestacao-${stage}`, label: 'SIGEF/SC', description: 'Abas na ordem do SIGEF.', missing: [...new Set(missing)], sections };
}
