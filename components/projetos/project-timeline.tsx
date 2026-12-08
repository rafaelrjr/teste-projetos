import type { TimelineEvent } from '@/lib/actions/timeline';

const TYPE_CONFIG: Record<TimelineEvent['type'], { dot: string; label: string }> = {
  projeto: { dot: 'bg-brand', label: 'Projeto' },
  documento: { dot: 'bg-gray-400', label: 'Documento' },
  nf: { dot: 'bg-status-warn', label: 'Nota fiscal' },
  pagamento: { dot: 'bg-status-ok', label: 'Pagamento' },
  foto: { dot: 'bg-status-info', label: 'Foto' },
  extrato: { dot: 'bg-gray-500', label: 'Extrato' },
};

function formatDate(dateStr: string) {
  const hasTime = dateStr.includes('T');
  return new Date(dateStr).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    ...(hasTime ? {} : {}),
  });
}

export function ProjectTimeline({ events }: { events: TimelineEvent[] }) {
  if (events.length === 0) {
    return <p className="text-sm text-gray-400">Nenhum evento registrado ainda.</p>;
  }

  return (
    <div className="space-y-0">
      {events.map((event, i) => {
        const config = TYPE_CONFIG[event.type];
        const isLast = i === events.length - 1;
        return (
          <div key={event.id} className="relative flex gap-3 pb-5">
            {!isLast && (
              <div className="absolute left-[5px] top-3 h-full w-px bg-gray-200" />
            )}
            <div className={`relative z-10 mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${config.dot}`} />
            <div className="flex-1 pt-0">
              <p className="text-xs text-gray-400">{formatDate(event.date)}</p>
              <p className="text-sm text-gray-700">{event.label}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
