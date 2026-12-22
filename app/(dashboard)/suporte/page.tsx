import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { TicketForm } from '@/components/suporte/ticket-form';
import { TICKET_KINDS, TICKET_STATUS } from '@/lib/chamados';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Pedidos e sugestões' };

const STATUS_STYLE: Record<string, string> = {
  novo: 'bg-gray-100 text-gray-700',
  em_analise: 'bg-blue-50 text-blue-700',
  aprovado: 'bg-green-50 text-green-700',
  em_desenvolvimento: 'bg-amber-50 text-amber-800',
  concluido: 'bg-green-100 text-green-800',
  recusado: 'bg-gray-100 text-gray-600',
};

export default async function SuportePage({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const { tipo } = await searchParams;

  const { data: tickets } = await supabase.from('tickets').select('id, kind, title, description, status, owner_note, created_at, created_by').order('created_at', { ascending: false }).limit(50);
  const ids = (tickets ?? []).map((t) => t.id);
  const { data: files } = ids.length ? await supabase.from('ticket_files').select('ticket_id, file_name, file_path').in('ticket_id', ids) : { data: [] };
  const admin = createAdminClient();
  const links = new Map<string, { name: string; url: string }[]>();
  for (const f of files ?? []) {
    const { data: s } = await admin.storage.from('tickets').createSignedUrl(f.file_path, 3600);
    if (s?.signedUrl) links.set(f.ticket_id, [...(links.get(f.ticket_id) ?? []), { name: f.file_name, url: s.signedUrl }]);
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Pedidos e sugestões</h1>
        <p className="mt-1 text-sm text-gray-500">
          Peça melhorias, adaptações ou envie o modelo de prestação de contas do seu financiador. Cada pedido é estudado e, se for viável, aprovado para desenvolvimento.
        </p>
      </div>
      <TicketForm defaultKind={tipo && tipo in TICKET_KINDS ? tipo : 'melhoria'} />

      <section>
        <h2 className="mb-2 text-sm font-bold text-gray-900">Pedidos da sua instituição</h2>
        <div className="space-y-3">
          {(tickets ?? []).length === 0 && <p className="rounded-2xl border border-gray-200 bg-white p-4 text-sm text-gray-500">Nenhum pedido ainda.</p>}
          {(tickets ?? []).map((t) => (
            <article key={t.id} className="rounded-2xl border border-gray-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-gray-900">{t.title}</h3>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLE[t.status] ?? ''}`}>{TICKET_STATUS[t.status] ?? t.status}</span>
              </div>
              <p className="mt-0.5 text-xs text-gray-500">
                {TICKET_KINDS[t.kind] ?? t.kind} · {new Date(t.created_at).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}
              </p>
              <p className="mt-2 whitespace-pre-wrap text-sm text-gray-700">{t.description}</p>
              {(links.get(t.id) ?? []).length > 0 && (
                <p className="mt-2 text-xs text-gray-500">
                  Anexos: {(links.get(t.id) ?? []).map((l, i) => (
                    <span key={l.url}>{i > 0 && ', '}<a href={l.url} target="_blank" rel="noopener noreferrer" className="underline">{l.name}</a></span>
                  ))}
                </p>
              )}
              {t.owner_note && (
                <div className="mt-3 rounded-lg bg-[#F3F2FB] p-3 text-sm text-gray-800">
                  <p className="mb-0.5 text-xs font-semibold text-[#3B33D6]">Resposta da Peo Sistemas</p>
                  <p className="whitespace-pre-wrap">{t.owner_note}</p>
                </div>
              )}
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
