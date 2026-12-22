import Link from 'next/link';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireOwnerPage } from '@/lib/auth/owner';
import { TicketControls } from '@/components/dono/ticket-controls';
import { TICKET_KINDS, TICKET_STATUS } from '@/lib/chamados';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Chamados · Painel do dono' };

export default async function ChamadosPage() {
  await requireOwnerPage();
  const admin = createAdminClient();
  const { data: tickets } = await admin.from('tickets').select('*').order('created_at', { ascending: false }).limit(100);
  const ids = (tickets ?? []).map((t) => t.id);
  const orgIds = [...new Set((tickets ?? []).map((t) => t.organization_id))];
  const [{ data: files }, { data: orgs }] = await Promise.all([
    ids.length ? admin.from('ticket_files').select('ticket_id, file_name, file_path').in('ticket_id', ids) : Promise.resolve({ data: [] as { ticket_id: string; file_name: string; file_path: string }[] }),
    orgIds.length ? admin.from('organization_settings').select('organization_id, company_name').in('organization_id', orgIds) : Promise.resolve({ data: [] as { organization_id: string; company_name: string }[] }),
  ]);
  const orgName = new Map((orgs ?? []).map((o) => [o.organization_id, o.company_name]));
  const links = new Map<string, { name: string; url: string }[]>();
  for (const f of files ?? []) {
    const { data: s } = await admin.storage.from('tickets').createSignedUrl(f.file_path, 3600);
    if (s?.signedUrl) links.set(f.ticket_id, [...(links.get(f.ticket_id) ?? []), { name: f.file_name, url: s.signedUrl }]);
  }

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-8">
      <div className="mx-auto max-w-4xl space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold text-gray-900">Chamados</h1>
          <Link href="/dono" className="text-sm text-gray-600 underline">Painel do dono</Link>
        </div>
        {(tickets ?? []).length === 0 && <p className="text-sm text-gray-500">Nenhum chamado ainda.</p>}
        {(tickets ?? []).map((t) => (
          <article key={t.id} className="rounded-2xl border border-gray-200 bg-white p-4">
            <p className="text-sm font-semibold text-gray-900">{t.title}</p>
            <p className="text-xs text-gray-500">
              {orgName.get(t.organization_id) ?? 'Instituição'} · {TICKET_KINDS[t.kind] ?? t.kind} · {new Date(t.created_at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })} · {TICKET_STATUS[t.status]}
            </p>
            <p className="mt-2 whitespace-pre-wrap text-sm text-gray-700">{t.description}</p>
            {(links.get(t.id) ?? []).length > 0 && (
              <p className="mt-2 text-xs text-gray-500">
                Anexos: {(links.get(t.id) ?? []).map((l, i) => (
                  <span key={l.url}>{i > 0 && ', '}<a href={l.url} target="_blank" rel="noopener noreferrer" className="underline">{l.name}</a></span>
                ))}
              </p>
            )}
            <TicketControls id={t.id} status={t.status} note={t.owner_note} />
          </article>
        ))}
      </div>
    </div>
  );
}
