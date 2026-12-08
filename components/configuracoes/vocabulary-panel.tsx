'use client';

import { useState, useTransition } from 'react';
import { Check, Pencil, Plus, X, EyeOff, Eye } from 'lucide-react';
import { addListItem, renameListItem, setListItemActive, type ListKind } from '@/lib/actions/vocabulario';
import { VOCAB_SECTIONS, type VocabItem } from '@/lib/vocabulary';

type SimpleItem = { id: string; name: string; active: boolean };

type Row = { id: string; label: string; active: boolean };

type Section = { kind: ListKind; title: string; hint: string; rows: Row[] };

export function VocabularyPanel({
  vocabulary,
  fundingSources,
  statuses,
}: {
  vocabulary: VocabItem[];
  fundingSources: SimpleItem[];
  statuses: SimpleItem[];
}) {
  const sections: Section[] = [
    {
      kind: 'funding_source',
      title: 'Fontes de recurso',
      hint: 'De onde vem o dinheiro do projeto (ex: Emenda Parlamentar, Fundo Municipal, Empresa Privada). Fontes com a palavra "emenda" mostram os campos de parlamentar e nº da emenda.',
      rows: fundingSources.map((f) => ({ id: f.id, label: f.name, active: f.active })),
    },
    {
      kind: 'project_status',
      title: 'Status do projeto',
      hint: 'Etapas pelas quais um projeto passa. O primeiro da lista é o status inicial de projetos criados pela IA.',
      rows: statuses.map((s) => ({ id: s.id, label: s.name, active: s.active })),
    },
    ...VOCAB_SECTIONS.map((s) => ({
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
                  title="Salvar"
                >
                  <Check size={16} />
                </button>
                <button type="button" onClick={() => setEditingId(null)} className="rounded p-1 text-gray-400 hover:bg-gray-100" title="Cancelar">
                  <X size={16} />
                </button>
              </>
            ) : (
              <>
                <span className={`flex-1 ${row.active ? 'text-gray-900' : 'text-gray-400 line-through'}`}>{row.label}</span>
                {!row.active && <span className="text-xs text-gray-400">desativado</span>}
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
                  onClick={() => run(() => setListItemActive(section.kind, row.id, !row.active))}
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
