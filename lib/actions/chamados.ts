'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { currentOwnerEmail } from '@/lib/auth/owner';
import { sendEmail, ownerNotifyAddress } from '@/lib/email/send';
import { TICKET_KINDS, TICKET_STATUS, MAX_TICKET_FILES, MAX_TICKET_FILE_MB } from '@/lib/chamados';

export type TicketState = { error?: string; message?: string; id?: string };

const BUCKET = 'tickets';
const SITE = () =>
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '');

// 1) Cria o chamado (texto). Os anexos sobem depois, um por vez (uploadTicketFile).
export async function createTicket(input: { kind: string; title: string; description: string }): Promise<TicketState> {
  const kind = input.kind in TICKET_KINDS ? input.kind : 'melhoria';
  const title = input.title.trim().slice(0, 140);
  const description = input.description.trim().slice(0, 5000);
  if (title.length < 3) return { error: 'Dê um título ao pedido.' };
  if (description.length < 10) return { error: 'Descreva o pedido com um pouco mais de detalhe.' };

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: 'Sessão expirada. Entre novamente.' };
  const { data: profile } = await supabase.from('profiles').select('organization_id, full_name, active').eq('id', user.id).maybeSingle();
  if (!profile?.active || !profile.organization_id) return { error: 'Seu usuário está inativo.' };

  const { data, error } = await supabase
    .from('tickets')
    .insert({ organization_id: profile.organization_id, created_by: user.id, kind, title, description })
    .select('id')
    .single();
  if (error || !data) return { error: 'Não foi possível registrar o pedido agora. Tente novamente.' };

  revalidatePath('/suporte');
  return { id: data.id };
}

// 2) Anexa um arquivo ao chamado (um por chamada, por causa do limite de tamanho da hospedagem).
export async function uploadTicketFile(formData: FormData): Promise<TicketState> {
  const ticketId = String(formData.get('ticket_id') ?? '');
  const file = formData.get('file') as File | null;
  if (!ticketId || !file || file.size === 0) return { error: 'Arquivo ausente.' };
  if (file.size > MAX_TICKET_FILE_MB * 1024 * 1024) return { error: `${file.name}: acima de ${MAX_TICKET_FILE_MB} MB.` };

  const supabase = await createClient();
  const { data: ticket } = await supabase.from('tickets').select('id, organization_id, created_by').eq('id', ticketId).maybeSingle();
  const { data: { user } } = await supabase.auth.getUser();
  if (!ticket || !user || ticket.created_by !== user.id) return { error: 'Pedido não encontrado.' };

  const admin = createAdminClient();
  const { count } = await admin.from('ticket_files').select('id', { count: 'exact', head: true }).eq('ticket_id', ticketId);
  if ((count ?? 0) >= MAX_TICKET_FILES) return { error: `Máximo de ${MAX_TICKET_FILES} arquivos por pedido.` };

  const safe = file.name.replace(/[^\w.\-]+/g, '_').slice(-80) || 'arquivo';
  const path = `${ticket.organization_id}/${ticketId}/${Date.now()}-${safe}`;
  const { error: upErr } = await admin.storage.from(BUCKET).upload(path, file, { contentType: file.type || 'application/octet-stream' });
  if (upErr) return { error: `${file.name}: falha no envio.` };
  const { error: dbErr } = await admin.from('ticket_files').insert({ ticket_id: ticketId, organization_id: ticket.organization_id, file_path: path, file_name: file.name, size_bytes: file.size });
  if (dbErr) {
    await admin.storage.from(BUCKET).remove([path]);
    return { error: `${file.name}: falha ao registrar.` };
  }
  return {};
}

// 3) Avisa o dono por e-mail (depois que os anexos subiram).
export async function notifyTicketCreated(ticketId: string): Promise<void> {
  const to = ownerNotifyAddress();
  if (!to) return;
  const supabase = await createClient();
  const { data: t } = await supabase.from('tickets').select('id, organization_id, kind, title, description, created_by').eq('id', ticketId).maybeSingle();
  if (!t) return;
  const admin = createAdminClient();
  const [{ data: org }, { data: files }, { data: prof }, userRes] = await Promise.all([
    admin.from('organization_settings').select('company_name').eq('organization_id', t.organization_id).maybeSingle(),
    admin.from('ticket_files').select('file_name, file_path').eq('ticket_id', t.id),
    admin.from('profiles').select('full_name').eq('id', t.created_by).maybeSingle(),
    admin.auth.admin.getUserById(t.created_by),
  ]);
  const links: string[] = [];
  for (const f of files ?? []) {
    const { data: s } = await admin.storage.from(BUCKET).createSignedUrl(f.file_path, 60 * 60 * 24 * 7);
    links.push(`- ${f.file_name}: ${s?.signedUrl ?? '(indisponível)'}`);
  }
  const email = userRes.data.user?.email ?? undefined;
  await sendEmail({
    to,
    replyTo: email,
    subject: `[Peo Projetos] ${TICKET_KINDS[t.kind] ?? t.kind}: ${t.title}`,
    text: [
      `Instituição: ${org?.company_name ?? '—'}`,
      `Pedido por: ${prof?.full_name ?? '—'} <${email ?? '—'}>`,
      `Tipo: ${TICKET_KINDS[t.kind] ?? t.kind}`,
      '',
      t.title,
      '',
      t.description,
      '',
      links.length ? `Anexos (links válidos por 7 dias):\n${links.join('\n')}` : 'Sem anexos.',
      '',
      `Responder e acompanhar: ${SITE()}/dono/chamados`,
    ].join('\n'),
  });
}

// Dono: muda o andamento e escreve a resposta que o cliente vê.
export async function updateTicketByOwner(_prev: TicketState, formData: FormData): Promise<TicketState> {
  if (!(await currentOwnerEmail())) return { error: 'Acesso restrito ao dono do sistema.' };
  const id = String(formData.get('id') ?? '');
  const status = String(formData.get('status') ?? '');
  const note = String(formData.get('owner_note') ?? '').trim().slice(0, 3000) || null;
  if (!id || !(status in TICKET_STATUS)) return { error: 'Dados inválidos.' };
  const admin = createAdminClient();
  const { data: before } = await admin.from('tickets').select('status, created_by, title').eq('id', id).maybeSingle();
  const { error } = await admin.from('tickets').update({ status, owner_note: note, updated_at: new Date().toISOString() }).eq('id', id);
  if (error) return { error: 'Não foi possível salvar.' };

  // Avisa quem pediu quando o andamento muda (só funciona com domínio verificado no Resend).
  if (before && before.status !== status && process.env.RESEND_FROM) {
    const u = await admin.auth.admin.getUserById(before.created_by);
    const to = u.data.user?.email;
    if (to) {
      await sendEmail({
        to,
        subject: `Seu pedido "${before.title}" mudou para: ${TICKET_STATUS[status]}`,
        text: `Olá!\n\nO andamento do seu pedido "${before.title}" agora é: ${TICKET_STATUS[status]}.\n${note ? `\nResposta:\n${note}\n` : ''}\nAcompanhe em ${SITE()}/suporte\n\nPeo Sistemas`,
      });
    }
  }
  revalidatePath('/dono/chamados');
  revalidatePath('/suporte');
  return { message: 'Salvo.' };
}
