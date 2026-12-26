import type { Metadata } from 'next';
import { ShieldCheck, FileText, Landmark, Receipt } from 'lucide-react';
import { PRODUCT_NAME } from '@/lib/product';

// Página de demonstração PÚBLICA, com dados 100% fictícios (nada vem do banco).
// Mostra o que um auditor, conselheiro ou financiador vê ao escanear o QR Code de uma etiqueta.

export const metadata: Metadata = {
  title: `Exemplo de página pública | ${PRODUCT_NAME}`,
  description: 'Veja como um financiador ou auditor confere um projeto pelo QR Code. Dados fictícios.',
};

const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const ITEMS = [
  { name: 'Fogão industrial 6 bocas', cat: 'Equipamento', qp: 1, vp: 3200, qe: 1, ve: 3150 },
  { name: 'Geladeira vertical 4 portas', cat: 'Equipamento', qp: 1, vp: 6800, qe: 1, ve: 6590 },
  { name: 'Bancada em aço inox', cat: 'Material permanente', qp: 2, vp: 1450, qe: 2, ve: 2900 },
  { name: 'Utensílios de cozinha (kit)', cat: 'Material de consumo', qp: 4, vp: 380, qe: 0, ve: 0 },
];

const INVOICES = [
  {
    supplier: 'Equipamentos Modelo Ltda.',
    number: '1234',
    value: 9740,
    issued: '12/03/2026',
    paid: '18/03/2026',
    lines: ['Fogão industrial 6 bocas — 1 x R$ 3.150,00 = R$ 3.150,00', 'Geladeira vertical 4 portas — 1 x R$ 6.590,00 = R$ 6.590,00'],
  },
  {
    supplier: 'Inox Exemplo ME',
    number: '587',
    value: 2900,
    issued: '02/04/2026',
    paid: '09/04/2026',
    lines: ['Bancada em aço inox — 2 x R$ 1.450,00 = R$ 2.900,00'],
  },
];

export default function ExemploPage() {
  const planned = ITEMS.reduce((s, i) => s + i.qp * i.vp, 0);
  const executed = ITEMS.reduce((s, i) => s + i.ve, 0);
  const contact = process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? 'contato@peosistemas.com.br';

  return (
    <div className="min-h-screen bg-gray-50 px-4 pb-10">
      <div className="mx-auto max-w-3xl">
        <div className="sticky top-0 z-10 -mx-4 mb-6 bg-[#12123A] px-4 py-3 text-sm text-white">
          <p className="mx-auto max-w-3xl">
            <b>Exemplo com dados fictícios.</b> É assim que quem escaneia o QR Code de uma etiqueta enxerga o projeto, só para leitura.
          </p>
        </div>

        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-gray-200 bg-white p-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand text-sm font-bold text-white">AEE</div>
          <div>
            <p className="text-sm font-semibold text-gray-900">Associação Esperança Exemplo</p>
            <p className="flex items-center gap-1 text-xs text-status-ok">
              <ShieldCheck size={13} /> Página pública de conferência — somente leitura
            </p>
          </div>
        </div>

        <div className="mb-6 rounded-2xl border border-gray-200 bg-white p-5">
          <h1 className="text-lg font-bold text-gray-900">EX-001 — Equipar a cozinha comunitária</h1>
          <p className="mt-1 text-sm text-gray-500">Emenda parlamentar · Prefeitura Exemplo · Em execução</p>
          <div className="mt-3 text-sm">
            <p className="text-xs uppercase tracking-wide text-gray-400">Objeto</p>
            <p className="mt-0.5 text-gray-700">Aquisição de equipamentos para a cozinha comunitária que serve refeições a 120 pessoas por dia.</p>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div><p className="text-xs text-gray-400">Vigência</p><p className="text-gray-700">01/03/2026 a 28/02/2027</p></div>
            <div><p className="text-xs text-gray-400">Valor aprovado</p><p className="font-semibold text-gray-700">{money(18000)}</p></div>
            <div><p className="text-xs text-gray-400">Orçado (itens)</p><p className="font-semibold text-gray-700">{money(planned)}</p></div>
            <div><p className="text-xs text-gray-400">Executado</p><p className="font-semibold text-gray-700">{money(executed)}</p></div>
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-400">
            <span>Emenda: 0000/2026</span>
            <span>Termo de Fomento nº 000/2026</span>
          </div>
        </div>

        <Section title="Itens do orçamento">
          <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
            <table className="table-cards w-full min-w-[600px] text-sm">
              <thead className="border-b border-gray-200 bg-gray-50 text-left text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-4 py-2">Item</th>
                  <th className="px-4 py-2">Categoria</th>
                  <th className="px-4 py-2 text-right">Qtd. prevista</th>
                  <th className="px-4 py-2 text-right">Valor previsto</th>
                  <th className="px-4 py-2 text-right">Qtd. executada</th>
                  <th className="px-4 py-2 text-right">Valor executado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {ITEMS.map((i) => (
                  <tr key={i.name}>
                    <td data-primary className="px-4 py-2 text-gray-700">{i.name}</td>
                    <td data-label="Categoria" className="px-4 py-2 text-gray-500">{i.cat}</td>
                    <td data-label="Qtd. prevista" className="px-4 py-2 text-right text-gray-700">{i.qp}</td>
                    <td data-label="Valor previsto" className="px-4 py-2 text-right text-gray-700">{money(i.qp * i.vp)}</td>
                    <td data-label="Qtd. executada" className="px-4 py-2 text-right text-gray-700">{i.qe}</td>
                    <td data-label="Valor executado" className="px-4 py-2 text-right text-gray-700">{money(i.ve)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <Section title="Notas fiscais e pagamentos">
          <div className="space-y-2">
            {INVOICES.map((inv) => (
              <div key={inv.number} className="rounded-2xl border border-gray-200 bg-white p-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-gray-700">{inv.supplier} — NF {inv.number}</p>
                    <p className="text-xs text-gray-400">{money(inv.value)} · Emitida em {inv.issued}</p>
                  </div>
                  <span className="whitespace-nowrap rounded-full bg-status-ok/10 px-2 py-0.5 text-xs font-medium text-status-ok">Pago em {inv.paid}</span>
                </div>
                <div className="mt-2 space-y-1 border-t border-gray-100 pt-2">
                  {inv.lines.map((l) => <p key={l} className="text-xs text-gray-500">{l}</p>)}
                </div>
                <div className="mt-2 flex gap-3 text-xs text-gray-400">
                  <span className="flex items-center gap-1"><FileText size={12} /> Nota fiscal (exemplo)</span>
                  <span className="flex items-center gap-1"><Receipt size={12} /> Comprovante (exemplo)</span>
                </div>
              </div>
            ))}
          </div>
        </Section>

        <Section title="Extratos bancários">
          <div className="rounded-2xl border border-gray-200 bg-white p-3 text-sm">
            <p className="flex items-center gap-1.5 text-gray-700"><Landmark size={14} className="text-gray-400" /> Conta corrente</p>
            <div className="mt-2 space-y-1">
              {['01/03/2026 — 31/03/2026', '01/04/2026 — 30/04/2026'].map((p) => (
                <div key={p} className="rounded-lg bg-gray-50 px-3 py-1.5 text-xs text-gray-600">{p} · Banco Exemplo</div>
              ))}
            </div>
          </div>
        </Section>

        <div className="mt-8 rounded-2xl bg-[#12123A] p-5 text-center text-white">
          <p className="text-base font-semibold">Quer isso para a sua instituição?</p>
          <p className="mt-1 text-sm text-white/80">Teste grátis por 14 dias, sem cartão.</p>
          <a href={`mailto:${contact}?subject=Quero testar o ${PRODUCT_NAME}`} className="mt-3 inline-block rounded-xl bg-[#FFB400] px-5 py-3 text-sm font-bold text-[#12123A]">
            Falar com a Peo Sistemas
          </a>
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-6">
      <h2 className="mb-2 text-sm font-bold text-gray-900">{title}</h2>
      {children}
    </section>
  );
}
