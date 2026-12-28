import { PRODUCT_NAME } from '@/lib/product';

// Modelos dos e-mails automáticos. Cada um devolve assunto, HTML e texto simples.
// HTML de e-mail: tabelas e estilos inline, sem imagens externas (muitos programas de e-mail as bloqueiam).

export type Mail = { subject: string; html: string; text: string };

const BRAND = '#3B33D6';
const NIGHT = '#12123A';

function siteUrl(): string {
  return (
    process.env.NEXT_PUBLIC_SITE_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'https://projetos.peosistemas.com.br')
  ).replace(/\/$/, '');
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function layout(opts: { title: string; paragraphs: string[]; button?: { label: string; url: string }; note?: string }): string {
  const contact = process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? 'contato@peosistemas.com.br';
  const body = opts.paragraphs.map((p) => `<p style="margin:0 0 14px;font-size:16px;line-height:1.55;color:#1f2937">${p}</p>`).join('');
  const button = opts.button
    ? `<p style="margin:22px 0"><a href="${opts.button.url}" style="display:inline-block;background:${BRAND};color:#ffffff;text-decoration:none;font-weight:700;font-size:16px;padding:14px 26px;border-radius:12px">${esc(opts.button.label)}</a></p>`
    : '';
  const note = opts.note ? `<p style="margin:18px 0 0;font-size:14px;line-height:1.5;color:#5E5D80">${opts.note}</p>` : '';
  return `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#F3F2FB;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F3F2FB"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="background:${NIGHT};padding:18px 28px;color:#ffffff;font-size:18px;font-weight:700">${PRODUCT_NAME}</td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:${NIGHT}">${esc(opts.title)}</h1>
${body}${button}${note}
</td></tr>
<tr><td style="padding:16px 28px;background:#F3F2FB;font-size:13px;color:#5E5D80">Dúvidas? Responda este e-mail ou escreva para ${esc(contact)}.<br>Peo Sistemas</td></tr>
</table></td></tr></table></body></html>`;
}

function plain(title: string, paragraphs: string[], button?: { label: string; url: string }): string {
  const strip = (s: string) => s.replace(/<[^>]+>/g, '');
  return [title, '', ...paragraphs.map(strip), button ? `${button.label}: ${button.url}` : '', '', 'Peo Sistemas'].join('\n');
}

function build(subject: string, title: string, paragraphs: string[], button?: { label: string; url: string }, note?: string): Mail {
  return { subject, html: layout({ title, paragraphs, button, note }), text: plain(title, paragraphs, button) };
}

export function welcomeMail(o: { name: string; company: string }): Mail {
  const first = esc(o.name.split(' ')[0] || o.name);
  return build(
    `Bem-vindo(a) ao ${PRODUCT_NAME}`,
    `Olá, ${first}! Seu acesso está pronto.`,
    [
      `A conta de <b>${esc(o.company)}</b> foi criada e você tem <b>14 dias grátis</b> para testar o plano Profissional, sem cartão.`,
      'Para começar: cadastre um projeto (um assistente guia o passo a passo), lance as notas fiscais e fotos e, na hora de prestar contas, gere os documentos prontos.',
    ],
    { label: 'Abrir o sistema', url: `${siteUrl()}/dashboard` },
    'Se precisar de ajuda, use "Pedidos e sugestões" dentro do sistema ou responda este e-mail.'
  );
}

// Aviso de exclusão: não depende da opção "avisos por e-mail" da instituição.
export function retentionMail(o: { company: string; date: string; final: boolean }): Mail {
  return build(
    o.final ? `Último aviso: seus dados serão excluídos em ${o.date}` : `Salve seus dados: exclusão a partir de ${o.date}`,
    o.final ? 'Último aviso antes da exclusão' : 'Salve seus dados',
    [
      `<b>${esc(o.company)}</b> está sem assinatura ativa, em <b>modo consulta</b>.`,
      `Os dados e arquivos serão guardados até <b>${esc(o.date)}</b>. A partir dessa data serão excluídos de forma definitiva, incluindo os backups.`,
      'Para salvar: entre como administrador, abra <b>Configurações > Backup</b>, toque em <b>Fazer backup agora</b> e depois em <b>Baixar .zip</b>. Guarde também os relatórios e prestações de contas em PDF.',
      'Para manter tudo no sistema, basta assinar um plano antes dessa data.',
    ],
    { label: 'Salvar meus dados', url: `${siteUrl()}/configuracoes` }
  );
}

export function retentionOwnerMail(o: { companies: string[] }): Mail {
  return build(
    `${PRODUCT_NAME}: há dados para excluir`,
    'Prazo de 90 dias encerrado',
    ['Estas instituições já podem ter os dados excluídos:', ...o.companies.map((c) => `• ${esc(c)}`), 'No painel do dono, seção "Sem assinatura", confira cada uma e confirme a exclusão.'],
    { label: 'Abrir o painel', url: `${siteUrl()}/dono#exclusao` }
  );
}

export function trialEndingMail(o: { company: string; daysLeft: number; endsOn: string }): Mail {
  const days = o.daysLeft === 1 ? '1 dia' : `${o.daysLeft} dias`;
  return build(
    `Seu teste grátis termina em ${days}`,
    `Seu teste termina em ${days}`,
    [
      `O teste grátis de <b>${esc(o.company)}</b> vai até <b>${esc(o.endsOn)}</b>.`,
      'Para continuar lançando notas, fotos e gerando documentos, escolha um plano. Se o teste acabar sem assinatura, o sistema fica só para consulta e seus dados são guardados por 90 dias; depois disso são excluídos.',
    ],
    { label: 'Escolher um plano', url: `${siteUrl()}/configuracoes` }
  );
}

export function trialEndedMail(o: { company: string }): Mail {
  return build(
    'Seu teste grátis terminou',
    'Seu teste terminou, seus dados estão guardados',
    [
      `O teste de <b>${esc(o.company)}</b> acabou. O sistema está em <b>modo consulta</b>: você ainda vê e imprime tudo o que lançou, mas não pode lançar novos dados.`,
      'Ao assinar um plano, o acesso completo volta na hora. Sem assinatura, os dados são guardados por 90 dias e depois excluídos.',
    ],
    { label: 'Assinar um plano', url: `${siteUrl()}/configuracoes` }
  );
}

export function paymentConfirmedMail(o: { company: string }): Mail {
  return build(
    'Pagamento confirmado',
    'Pagamento confirmado, obrigado!',
    [`Recebemos o pagamento da assinatura de <b>${esc(o.company)}</b>. O acesso segue liberado.`],
    { label: 'Abrir o sistema', url: `${siteUrl()}/dashboard` }
  );
}

export function paymentOverdueMail(o: { company: string; graceDays: number }): Mail {
  return build(
    'Pagamento em atraso',
    'Não identificamos o pagamento da assinatura',
    [
      `A cobrança da assinatura de <b>${esc(o.company)}</b> está em atraso. Você tem <b>${o.graceDays} dias</b> para regularizar sem perder nenhuma função.`,
      'Depois desse prazo o sistema passa ao modo consulta e os dados são guardados por 90 dias. Se já pagou, desconsidere: a confirmação pode levar até 1 dia útil.',
    ],
    { label: 'Ver a cobrança', url: `${siteUrl()}/configuracoes` }
  );
}

export function subscriptionCanceledMail(o: { company: string }): Mail {
  return build(
    'Assinatura cancelada',
    'Sua assinatura foi cancelada',
    [
      `A assinatura de <b>${esc(o.company)}</b> foi cancelada. O sistema fica em modo consulta quando o período pago terminar e os dados são guardados por 90 dias; depois disso são excluídos.`,
      'Para voltar, é só assinar de novo quando quiser.',
    ],
    { label: 'Assinar de novo', url: `${siteUrl()}/configuracoes` }
  );
}

export function alertsMail(o: { company: string; deadlines: string[]; summary: string[] }): Mail {
  const paragraphs = [`Avisos de <b>${esc(o.company)}</b>:`];
  if (o.deadlines.length) paragraphs.push('<b>Prazos</b>', ...o.deadlines.map((d) => `• ${esc(d)}`));
  if (o.summary.length) paragraphs.push('<b>Resumo da semana</b>', ...o.summary.map((d) => `• ${esc(d)}`));
  return build(
    o.deadlines.length ? `${PRODUCT_NAME}: prazo chegando` : `${PRODUCT_NAME}: pendências da semana`,
    o.deadlines.length ? 'Atenção aos prazos' : 'O que está pendente',
    paragraphs,
    { label: 'Ver no sistema', url: `${siteUrl()}/dashboard` },
    'Para parar de receber, desligue os avisos em Configurações > Dados da instituição.'
  );
}
