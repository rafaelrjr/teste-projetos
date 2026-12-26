'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { ArrowLeft, Printer, RotateCcw } from 'lucide-react';
import { uuidToShort } from '@/lib/utils/short-id';
import { QRCodeImg } from '@/components/ui/qrcode-img';
import { advancePatrimonyNumber } from '@/lib/actions/projetos';
import type { BudgetItem } from '@/lib/types/projeto';

type LabelSource = { id: string; text: string; quantity: number };

const SIZE_PRESETS = [
  { label: 'Personalizado', widthMm: 0, heightMm: 0 },
  { label: '33 x 22 mm (pequena)', widthMm: 33, heightMm: 22 },
  { label: '40 x 30 mm', widthMm: 40, heightMm: 30 },
  { label: '50 x 30 mm', widthMm: 50, heightMm: 30 },
  { label: '60 x 40 mm', widthMm: 60, heightMm: 40 },
  { label: '80 x 30 mm', widthMm: 80, heightMm: 30 },
  { label: '100 x 50 mm (grande)', widthMm: 100, heightMm: 50 },
];

const DEFAULT_PRESET_INDEX = 5; // 80x30mm

type LabelConfig = {
  showCode: boolean;
  showTr: boolean;
  showTerm: boolean;
  showAmendment: boolean;
  showGrantor: boolean;
  showTitle: boolean;
  showItemName: boolean;
  showPatrimony: boolean;
  showQrCode: boolean;
  customText: string;
  printMode: 'thermal' | 'grid';
  presetIndex: number;
  customWidth: number;
  customHeight: number;
};

const DEFAULT_CONFIG: LabelConfig = {
  showCode: true,
  showTr: true,
  showTerm: true,
  showAmendment: true,
  showGrantor: false,
  showTitle: false,
  showItemName: true,
  showPatrimony: true,
  showQrCode: true,
  customText: 'EQUIPAMENTO ADQUIRIDO COM RECURSO DO PROJETO',
  printMode: 'thermal',
  presetIndex: DEFAULT_PRESET_INDEX,
  customWidth: 80,
  customHeight: 30,
};

const STORAGE_KEY = 'peo-projetos:label-config';

export function LabelGenerator({
  companyName,
  publicPageEnabled,
  projectId,
  projectCode,
  projectTitle,
  trNumber,
  termNumber,
  termType,
  termTypeLabels,
  amendmentNumber,
  grantingPartner,
  initialPatrimonyNumber,
  budgetItems,
}: {
  companyName: string;
  publicPageEnabled: boolean;
  projectId: string;
  projectCode: string;
  projectTitle: string;
  trNumber: string | null;
  termNumber: string | null;
  termType: string | null;
  termTypeLabels: Record<string, string>;
  amendmentNumber: string | null;
  grantingPartner: string | null;
  initialPatrimonyNumber: number;
  budgetItems: BudgetItem[];
}) {
  const [config, setConfig] = useState<LabelConfig>(DEFAULT_CONFIG);
  const [loaded, setLoaded] = useState(false);

  // Carrega a última configuração salva (se houver) assim que a tela abre.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) setConfig({ ...DEFAULT_CONFIG, ...JSON.parse(saved) });
    } catch {
      // localStorage indisponível ou dado inválido — segue com o padrão
    }
    setLoaded(true);
  }, []);

  // Salva a cada alteração, para valer como padrão da próxima vez.
  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {
      // ignora se o navegador bloquear localStorage
    }
  }, [config, loaded]);

  function updateConfig<K extends keyof LabelConfig>(key: K, value: LabelConfig[K]) {
    setConfig((prev) => ({ ...prev, [key]: value }));
  }

  function resetConfig() {
    setConfig(DEFAULT_CONFIG);
  }

  const [sources, setSources] = useState<LabelSource[]>(
    budgetItems.map((item) => ({ id: item.id, text: item.item_name, quantity: Math.max(1, Math.round(item.quantity_executed) || 1) }))
  );

  // Número de patrimônio: começa sugerindo o próximo número salvo no
  // projeto (não mais fixo em 1), mas pode ser editado — útil tanto para
  // continuar a numeração quanto para reimprimir um número específico.
  const [startNumber, setStartNumber] = useState(initialPatrimonyNumber);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [savingNumber, setSavingNumber] = useState(false);

  const isCustomSize = config.presetIndex === 0;
  const widthMm = isCustomSize ? config.customWidth : SIZE_PRESETS[config.presetIndex].widthMm;
  const heightMm = isCustomSize ? config.customHeight : SIZE_PRESETS[config.presetIndex].heightMm;

  function updateQuantity(id: string, quantity: number) {
    setSources((prev) => prev.map((s) => (s.id === id ? { ...s, quantity: Math.min(500, Math.max(0, Math.floor(Number(quantity) || 0))) } : s)));
  }

  const labels: { text: string; index: number; itemId: string }[] = [];
  let patrimonyCounter = startNumber;
  for (const source of sources) {
    for (let i = 0; i < source.quantity; i++) {
      labels.push({ text: source.text, index: patrimonyCounter, itemId: source.id });
      patrimonyCounter++;
    }
  }

  const termLine = [termType ? termTypeLabels[termType] ?? null : null, termNumber ? `nº ${termNumber}` : null]
    .filter(Boolean)
    .join(' ');

  async function handlePrint() {
    if (autoAdvance && config.showPatrimony && labels.length > 0) {
      setSavingNumber(true);
      const nextNumber = startNumber + labels.length;
      await advancePatrimonyNumber(projectId, nextNumber).catch(() => null);
      setStartNumber(nextNumber);
      setSavingNumber(false);
    }
    window.print();
  }

  return (
    <div>
      {/* Estilo de impressão dinâmico — tamanho físico exato da etiqueta */}
      <style>{`
        @media print {
          @page { size: ${config.printMode === 'thermal' ? `${widthMm}mm ${heightMm}mm` : 'A4'}; margin: ${config.printMode === 'thermal' ? '0' : '10mm'}; }
          .label-item { break-inside: avoid; }
          .label-item:not(:last-child) { break-after: ${config.printMode === 'thermal' ? 'page' : 'auto'}; }
          ${config.printMode === 'thermal' ? '.label-print-container { margin: 0 !important; padding: 0 !important; max-width: none !important; }' : ''}
        }
      `}</style>

      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-gray-200 bg-white px-6 py-3 print:hidden">
        <Link href={`/projetos/${projectId}`} className="flex items-center gap-1.5 text-sm text-gray-600 hover:text-gray-900">
          <ArrowLeft size={16} />
          Voltar ao projeto
        </Link>
        <p className="text-sm font-medium text-gray-500">Gerador de Etiquetas</p>
        <button
          onClick={handlePrint}
          disabled={savingNumber}
          className="flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark"
        >
          <Printer size={16} />
          {savingNumber ? 'Salvando numeração...' : 'Imprimir'}
        </button>
      </div>

      <div className="mx-auto max-w-5xl p-6 print:hidden">
        {!publicPageEnabled && (
          <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
            A página pública do QR Code está desligada neste projeto: quem escanear a etiqueta verá "página indisponível".
            Ligue em Resumo, no cartão "Página pública do QR Code", antes de imprimir.
          </p>
        )}
        <div className="mb-6 rounded-2xl border border-gray-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-bold text-gray-900">Tamanho e modo de impressão</h2>
            <button
              type="button"
              onClick={resetConfig}
              className="flex items-center gap-1 text-xs text-gray-400 hover:text-gray-700"
              title="Restaurar configuração padrão" aria-label="Restaurar configuração padrão">
              <RotateCcw size={12} />
              Restaurar padrão
            </button>
          </div>

          <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">Modo</label>
              <select aria-label="Modo"
                value={config.printMode}
                onChange={(e) => updateConfig('printMode', e.target.value as 'thermal' | 'grid')}
                className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm"
              >
                <option value="thermal">Impressora térmica (1 etiqueta por página)</option>
                <option value="grid">Folha A4 (várias por página)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">Tamanho da etiqueta</label>
              <select aria-label="Tamanho da etiqueta"
                value={config.presetIndex}
                onChange={(e) => updateConfig('presetIndex', Number(e.target.value))}
                className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm"
              >
                {SIZE_PRESETS.map((preset, i) => (
                  <option key={preset.label} value={i}>
                    {preset.label}
                  </option>
                ))}
              </select>
            </div>
            {isCustomSize && (
              <div className="flex gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600">Largura (mm)</label>
                  <input aria-label="Largura (mm)"
                    type="number"
                    value={config.customWidth}
                    onChange={(e) => updateConfig('customWidth', Number(e.target.value))}
                    className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600">Altura (mm)</label>
                  <input aria-label="Altura (mm)"
                    type="number"
                    value={config.customHeight}
                    onChange={(e) => updateConfig('customHeight', Number(e.target.value))}
                    className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm"
                  />
                </div>
              </div>
            )}
          </div>
          <p className="text-xs text-gray-400">
            Para impressoras de etiqueta térmica, use o modo "Impressora térmica" com o tamanho da
            etiqueta que vocês compraram (padrão: 80x30mm) — cada etiqueta sai numa página separada,
            no tamanho exato. Para imprimir em folha A4 comum (adesivo), use o modo "Folha A4".
          </p>
        </div>

        <div className="mb-6 rounded-2xl border border-gray-200 bg-white p-5">
          <h2 className="mb-4 text-sm font-bold text-gray-900">Conteúdo das etiquetas</h2>

          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={config.showCode} onChange={(e) => updateConfig('showCode', e.target.checked)} />
              Código do projeto
            </label>
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={config.showTitle} onChange={(e) => updateConfig('showTitle', e.target.checked)} />
              Título do projeto
            </label>
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={config.showTr} onChange={(e) => updateConfig('showTr', e.target.checked)} />
              Número do TR
            </label>
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={config.showTerm} onChange={(e) => updateConfig('showTerm', e.target.checked)} />
              Tipo e número do termo
            </label>
            {amendmentNumber && (
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input type="checkbox" checked={config.showAmendment} onChange={(e) => updateConfig('showAmendment', e.target.checked)} />
                Número da emenda
              </label>
            )}
            {grantingPartner && (
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input type="checkbox" checked={config.showGrantor} onChange={(e) => updateConfig('showGrantor', e.target.checked)} />
                Concedente / parceiro
              </label>
            )}
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={config.showItemName} onChange={(e) => updateConfig('showItemName', e.target.checked)} />
              Nome do item
            </label>
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={config.showPatrimony} onChange={(e) => updateConfig('showPatrimony', e.target.checked)} />
              Numeração de patrimônio
            </label>
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={config.showQrCode} onChange={(e) => updateConfig('showQrCode', e.target.checked)} />
              QR Code (abre o item no sistema)
            </label>
          </div>

          {config.showPatrimony && (
            <div className="mb-4 rounded-lg bg-gray-50 p-3">
              <label className="mb-1 block text-xs font-medium text-gray-600">
                Número de patrimônio inicial desta impressão
              </label>
              <input aria-label="Número de patrimônio inicial desta impressão"
                type="number"
                min={1}
                value={startNumber}
                onChange={(e) => setStartNumber(Math.max(1, Number(e.target.value) || 1))}
                className="w-28 rounded-md border border-gray-300 px-2 py-1.5 text-sm"
              />
              <p className="mt-1 text-xs text-gray-400">
                Sugerido automaticamente com base na última numeração salva deste projeto — edite
                aqui se for reimprimir um número específico.
              </p>
              <label className="mt-2 flex items-center gap-2 text-xs text-gray-600">
                <input type="checkbox" checked={autoAdvance} onChange={(e) => setAutoAdvance(e.target.checked)} />
                Avançar a numeração salva automaticamente depois de imprimir
              </label>
              {!autoAdvance && (
                <p className="mt-1 text-xs text-status-warn">
                  Desligado — essa impressão não vai alterar o próximo número sugerido da próxima vez
                  (use isso ao reimprimir uma etiqueta já numerada).
                </p>
              )}
            </div>
          )}

          <div className="mb-4">
            <label className="mb-1 block text-xs font-medium text-gray-600">Texto fixo (opcional)</label>
            <input aria-label="Texto fixo (opcional)"
              value={config.customText}
              onChange={(e) => updateConfig('customText', e.target.value)}
              className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm"
            />
          </div>

          <p className="text-xs text-gray-400">
            Essa configuração fica salva neste navegador — da próxima vez que você abrir o gerador de
            etiquetas (mesmo em outro projeto), ela já vem preenchida assim.
          </p>
        </div>

        <div className="mb-6 rounded-2xl border border-gray-200 bg-white p-5">
          <h3 className="mb-2 text-xs font-semibold uppercase text-gray-500">Quantidade de etiquetas por item</h3>
          <div className="space-y-2">
            {sources.map((source) => (
              <div key={source.id} className="flex items-center justify-between gap-3 text-sm">
                <span className="text-gray-700">{source.text}</span>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={source.quantity}
                  onChange={(e) => updateQuantity(source.id, Number(e.target.value))}
                  className="w-20 rounded-md border border-gray-300 px-2 py-1 text-right text-sm"
                />
              </div>
            ))}
            {sources.length === 0 && (
              <p className="text-sm text-gray-400">Nenhum item de orçamento cadastrado neste projeto ainda.</p>
            )}
          </div>
        </div>

        <p className="text-xs text-gray-400">{labels.length} etiqueta(s) serão impressas — veja o preview abaixo.</p>
      </div>

      {/* Grade de etiquetas — visível na tela e na impressão.
          Importante: o tamanho das colunas é definido pelo tamanho real da
          etiqueta (via style inline), não por classes fixas do Tailwind —
          é isso que evita etiquetas se sobrepondo quando o tamanho é grande. */}
      <div
        className="label-print-container mx-auto max-w-5xl p-6 pt-0 print:p-4"
        style={
          config.printMode === 'grid'
            ? {
                display: 'grid',
                gridTemplateColumns: `repeat(auto-fill, ${widthMm}mm)`,
                gap: '4mm',
                justifyContent: 'center',
              }
            : { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4mm' }
        }
      >
        {labels.map((label, i) => {
          const qrUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/v/${uuidToShort(label.itemId)}`;
          return (
            <div
              key={i}
              className="label-item flex items-center gap-2 overflow-hidden rounded-lg border border-gray-300 bg-white p-2"
              style={{ width: `${widthMm}mm`, height: `${heightMm}mm`, boxSizing: 'border-box' }}
            >
              <div className="min-w-0 flex-1 overflow-hidden text-center">
                <p className="text-[11px] font-bold text-gray-900">{companyName.toUpperCase()}</p>
                {config.customText && <p className="text-[9px] leading-tight text-gray-600">{config.customText}</p>}
                {config.showTitle && <p className="mt-0.5 text-[9px] leading-tight text-gray-700">{projectTitle}</p>}
                {config.showItemName && <p className="mt-0.5 text-[10px] font-medium text-gray-800">{label.text}</p>}
                <div className="mt-0.5 flex flex-wrap justify-center gap-x-2 text-[9px] text-gray-500">
                  {config.showCode && <span>Projeto: {projectCode}</span>}
                  {config.showTr && trNumber && <span>TR: {trNumber}</span>}
                </div>
                {config.showTerm && termLine && <p className="text-[9px] text-gray-500">{termLine}</p>}
                {config.showAmendment && amendmentNumber && (
                  <p className="text-[9px] text-gray-500">Emenda nº {amendmentNumber}</p>
                )}
                {config.showGrantor && grantingPartner && (
                  <p className="text-[9px] leading-tight text-gray-500">{grantingPartner}</p>
                )}
                {config.showPatrimony && (
                  <p className="mt-0.5 text-[9px] font-semibold text-gray-700">
                    Patrimônio: {String(label.index).padStart(3, '0')}
                  </p>
                )}
              </div>
              {config.showQrCode && (
                <a
                  href={qrUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0"
                  title="Abrir página pública de verificação deste item"
                >
                  <QRCodeImg data={qrUrl} size={Math.min(120, Math.round(heightMm * 3.4))} />
                </a>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
