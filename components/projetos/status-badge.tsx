const STATUS_COLOR_MAP: Record<string, string> = {
  'Em elaboração': 'bg-gray-100 text-gray-600',
  'Aguardando aprovação': 'bg-status-warn/10 text-status-warn',
  'Em execução': 'bg-status-info/10 text-status-info',
  'Prestação de contas em andamento': 'bg-status-warn/10 text-status-warn',
  'Encerrado': 'bg-status-ok/10 text-status-ok',
  'Cancelado': 'bg-status-danger/10 text-status-danger',
};

const STATUS_DOT_MAP: Record<string, string> = {
  'Em elaboração': 'bg-gray-400',
  'Aguardando aprovação': 'bg-status-warn',
  'Em execução': 'bg-status-info',
  'Prestação de contas em andamento': 'bg-status-warn',
  'Encerrado': 'bg-status-ok',
  'Cancelado': 'bg-status-danger',
};

export function StatusBadge({ status }: { status: string | null }) {
  const label = status ?? 'Sem status';
  const classes = STATUS_COLOR_MAP[label] ?? 'bg-gray-100 text-gray-600';
  const dotClass = STATUS_DOT_MAP[label] ?? 'bg-gray-400';

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${classes}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
      {label}
    </span>
  );
}
