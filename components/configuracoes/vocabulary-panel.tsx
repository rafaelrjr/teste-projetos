'use client';

import { useState, useTransition } from 'react';
import { Check, Pencil, Plus, X, EyeOff, Eye } from 'lucide-react';
import { addListItem, renameListItem, setListItemActive, countListItemUsage, setFundingReportTemplate, setStatusFlags, type ListKind } from '@/lib/actions/vocabulario';
import { TEMPLATES, TEMPLATE_KEYS, guessTemplate } from '@/lib/utils/report-templates';
import { VOCAB_SECTIONS, type VocabItem } from '@/lib/vocabulary';

type SimpleItem = { id: string; name: string; active: boolean; report_template?: string | null; is_closed?: boolean; is_running?: boolean };

type Row = { id: string; label: string; active: boolean; template?: string | null; closed?: boolean; running?: boolean };

type Section = { kind: ListKind; title: string; hint: string; rows: Row[] };

export function VocabularyPanel({
  vocabulary,
  fundingSources,
  statuses,
  showCustomFields = true,
}: {
  vocabulary: VocabItem[];
  fundingSources: SimpleItem[];
  statuses: SimpleItem[];
  showCustomFields?: boolean;
}) {
  const sections: Section[] = [
    {
      kind: 'funding_source',
      title: 'Fontes de recurso',
      hint: 'De onde vem o dinheiro do projeto (ex: Emenda Parlamentar, Fundo Municipal, Empresa Privada). Fontes com a palavra "emenda" mostram os campos de parlamentar e nº da emenda. O seletor ao lado de cada fonte define o modelo de prestação de contas.',
      rows: fundingSources.map((f) => ({ id: f.id, label: f.name, active: f.active, template: f.report_template ?? '' })),
    },
    {
      kind: 'project_status',
      title: 'Status do projeto',
      hint: 'Etapas pelas quais um projeto passa. O primeiro da lista é o status inicial de projetos criados pela IA. Marque "Encerra" nos status finais (o projeto sai dos alertas) e "Em execução" no status que o painel deve contar como ativo.',
      rows: statuses.map((s) => ({ id: s.id, label: s.name, active: s.active, closed: !!s.is_closed, running: !!s.is_running })),
    },
    ...VOCAB_SECTIONS.filter((s) => showCustomFields || s.kind !== 'project_field').map((s) => ({
      kind: s.kind as ListKind,
      title: s.title,
      hint: s.hint,
      rows: vocabulary
        .filter((v) => v.kind === s.kind)
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((v) => ({ id: v.id, label: v.label, active: v.active })),
    })),
  ];

  return (
    <div className="space-y-4">
      <p className="text-xs text-gray-500">
        Estas listas aparecem como opções ao cadastrar projetos, itens e documentos. Itens
        desativados somem dos formulários, mas continuam aparecendo nos projetos que já os usam.
      </p>
      {sections.map((section) => (
        <SectionCard key={section.kind} section={section} />
      ))}
    </div>
  );
}

function SectionCard({ section }: { section: Section }) {
  const [pending, startTransition] = useTransition();
  const [newLabel, setNewLabel] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [error, setError] = useState<string | null>(null);

  function run(action: () => Promise<{ error?: string }>, after?: () => void) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.error) setError(result.error);
      else after?.();
    });
  }

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4">
      <h3 className="text-sm font-bold text-gray-900">{section.title}</h3>
      <p className="mb-3 text-xs text-gray-500">{section.hint}</p>

      <ul className="divide-y divide-gray-100">
        {section.rows.map((row) => (
          <li key={row.id} className="flex items-center gap-2 py-1.5 text-sm">
            {editingId === row.id ? (
              <>
                <input
                  value={editLabel}
                  onChange={(e) => setEditLabel(e.target.value)}
                  maxLength={80}
                  className="flex-1 rounded-md border border-gray-300 px-2 py-1 text-sm"
                  autoFocus
                />
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => run(() => renameListItem(section.kind, row.id, editLabel), () => setEditingId(null))}
                  className="rounded p-1 text-status-ok hover:bg-gray-100"
                  title="Salvar" aria-label="Salvar">
                  <Check size={16} />
                </button>
                <button type="button" onClick={() => setEditingId(null)} className="rounded p-1 text-gray-400 hover:bg-gray-100" title="Cancelar" aria-label="Cancelar">
                  <X size={16} />
                </button>
              </>
            ) : (
              <>
                <span className={`flex-1 ${row.active ? 'text-gray-900' : 'text-gray-400 line-through'}`}>{row.label}</span>
                {!row.active && <span className="text-xs text-gray-400">desativado</span>}
                {section.kind === 'project_status' && (
                  <span key={`${row.closed}-${row.running}`} className="flex items-center gap-2 text-xs text-gray-600">
                    <label className="flex items-center gap-1" title="Projetos neste status deixam de gerar alertas">
                      <input type="checkbox" defaultChecked={row.closed} disabled={pending}
                        onChange={(e) => run(() => setStatusFlags(row.id, { is_closed: e.target.checked }))} />
                      Encerra
                    </label>
                    <label className="flex items-center gap-1" title="Conta como projeto em execução no painel">
                      <input type="checkbox" defaultChecked={row.running} disabled={pending}
                        onChange={(e) => run(() => setStatusFlags(row.id, { is_running: e.target.checked }))} />
                      Em execução
                    </label>
                  </span>
                )}
                {section.kind === 'funding_source' && (
                  <select
                    aria-label={`Modelo de prestação de contas de ${row.label}`}
                    title="Modelo de prestação de contas"
                    defaultValue={row.template ?? ''}
                    disabled={pending}
                    onChange={(e) => run(() => setFundingReportTemplate(row.id, e.target.value))}
                    className="max-w-[11rem] rounded-md border border-gray-300 px-1.5 py-1 text-xs text-gray-700"
                  >
                    <option value="">Automático ({TEMPLATES[guessTemplate(row.label)].label.split(' (')[0].split(' /')[0]})</option>
                    {TEMPLATE_KEYS.map((k) => (
                      <option key={k} value={k}>{TEMPLATES[k].label}</option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(row.id);
                    setEditLabel(row.label);
                    setError(null);
                  }}
                  className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                  title="Renomear"
                >
                  <Pencil size={15} />
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() =>
                    run(async () => {
                      if (row.active) {
                        const used = await countListItemUsage(section.kind, row.id);
                        if (used > 0) {
                          const ok = window.confirm(
                            `"${row.label}" está em uso em ${used} ${used === 1 ? 'registro' : 'registros'}. Desativar não apaga nada: o item some das listas para novos cadastros, mas continua aparecendo onde já foi usado. Desativar mesmo assim?`
                          );
                          if (!ok) return {};
                        }
                      }
                      return setListItemActive(section.kind, row.id, !row.active);
                    })
                  }
                  className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                  title={row.active ? 'Desativar' : 'Reativar'}
                >
                  {row.active ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </>
            )}
          </li>
        ))}
        {section.rows.length === 0 && <li className="py-2 text-sm text-gray-400">Nenhum item cadastrado.</li>}
      </ul>

      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => addListItem(section.kind, newLabel), () => setNewLabel(''));
        }}
      >
        <input
          value={newLabel}
          onChange={(e) => setNewLabel(e.target.value)}
          maxLength={80}
          placeholder="Novo item..."
          className="flex-1 rounded-md border border-gray-300 px-2 py-1.5 text-sm"
        />
        <button
          type="submit"
          disabled={pending || !newLabel.trim()}
          className="flex items-center gap-1 rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-50"
        >
          <Plus size={14} /> Adicionar
        </button>
      </form>
      {error && <p className="mt-2 text-xs text-status-danger">{error}</p>}
    </div>
  );
}
