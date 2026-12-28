const TABLE_LABEL: Record<string, string> = {
  projects: 'Projeto',
  budget_items: 'Item de orçamento',
  invoices: 'Nota fiscal',
  invoice_items: 'Item de nota',
  project_requirements: 'Requisito',
  bank_statements: 'Conta/extrato',
  project_yields: 'Rendimento/devolução',
  profiles: 'Usuário',
};
const ACTION_LABEL: Record<string, string> = { insert: 'criou', update: 'alterou', delete: 'excluiu' };

export type AuditRow = {
  id: string;
  table_name: string;
  action: string;
  created_at: string;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  who: string | null;
};

function describe(row: AuditRow): string {
  const d = (row.new_data ?? row.old_data ?? {}) as Record<string, unknown>;
  const v = d.title ?? d.item_name ?? d.invoice_number ?? d.description ?? d.full_name ?? d.bank_name ?? d.code;
  return typeof v === 'string' ? v.slice(0, 80) : '';
}

// Últimas alterações feitas na instituição (visível só para administradores).
export function AuditPanel({ rows }: { rows: AuditRow[] }) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4">
      <p className="mb-3 text-xs text-gray-500">
        As 40 alterações mais recentes: quem fez, o quê e quando. O registro é automático e não pode ser editado.
      </p>
      {rows.length === 0 ? (
        <p className="py-2 text-sm text-gray-400">Nenhuma alteração registrada ainda.</p>
      ) : (
        <ul className="divide-y divide-gray-100 text-sm">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2">
              <span className="text-gray-800">
                <strong className="font-medium">{r.who ?? 'Sistema'}</strong> {ACTION_LABEL[r.action] ?? r.action}{' '}
                {(TABLE_LABEL[r.table_name] ?? r.table_name).toLowerCase()}
                {describe(r) && <span className="text-gray-500"> · {describe(r)}</span>}
              </span>
              <time className="shrink-0 text-xs text-gray-400" dateTime={r.created_at}>
                {new Date(r.created_at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })}
              </time>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
