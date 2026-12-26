// Envio de e-mail pelo Resend (https://resend.com). Sem RESEND_API_KEY, não envia nada
// (os chamados continuam aparecendo no painel do dono).
// RESEND_FROM: remetente, ex.: "Peo Projetos <avisos@peosistemas.com.br>" (exige domínio verificado no Resend).
// Sem RESEND_FROM usa o remetente de testes do Resend, que só entrega para o e-mail dono da conta Resend.
export async function sendEmail(opts: { to: string | string[]; subject: string; text: string; html?: string; replyTo?: string }): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.RESEND_FROM ?? 'Peo Projetos <onboarding@resend.dev>',
        to: opts.to,
        subject: opts.subject,
        text: opts.text,
        ...(opts.html ? { html: opts.html } : {}),
        reply_to: opts.replyTo,
      }),
    });
    if (!res.ok) console.error('[email]', res.status, await res.text().catch(() => ''));
    return res.ok;
  } catch (e) {
    console.error('[email]', e instanceof Error ? e.message : e);
    return false;
  }
}

export function ownerNotifyAddress(): string | null {
  const explicit = process.env.TICKETS_TO_EMAIL?.trim();
  if (explicit) return explicit;
  return (process.env.OWNER_EMAILS ?? '').split(',').map((s) => s.trim()).filter(Boolean)[0] ?? null;
}
