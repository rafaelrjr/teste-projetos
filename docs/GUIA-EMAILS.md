# Guia: e-mails do Peo Projetos

## 1. Resend (envio)
1. Em resend.com, menu **Domains → Add Domain** → `peosistemas.com.br`.
2. Copie os registros (SPF, DKIM) para o DNS do domínio (onde você registrou o domínio) e clique em **Verify**.
3. Em **API Keys**, crie uma chave. Coloque-a só na Vercel (nunca no GitHub nem no chat).
4. Variáveis na Vercel: `RESEND_API_KEY` e `RESEND_FROM` = `Peo Projetos <avisos@peosistemas.com.br>`. Faça um novo deploy.

## 2. E-mails automáticos do sistema (já no código)
Boas-vindas, teste terminando (3 dias antes), teste encerrado, pagamento confirmado, pagamento em atraso e assinatura cancelada. Rode no Supabase (SQL Editor) o arquivo `Atualizacao-email-log.sql` uma vez. O aviso diário roda sozinho (Vercel cron, ~08h de Brasília) e usa a variável `CRON_SECRET` que você já configurou.

## 3. E-mails do login (confirmação, recuperar senha, convite)
Estes são enviados pelo Supabase, não pelo sistema:
1. Supabase → **Authentication → Emails → SMTP Settings** → ative SMTP próprio:
   host `smtp.resend.com`, porta `465`, usuário `resend`, senha = sua chave do Resend, remetente `avisos@peosistemas.com.br`.
2. Em **Authentication → Emails → Templates**, cole o conteúdo de cada arquivo de `docs/emails-supabase/` no modelo correspondente (Confirm signup, Reset password, Invite user, Change email, Magic link) e ajuste o assunto (ex.: "Confirme seu e-mail - Peo Projetos").
3. Em **Authentication → URL Configuration**, confirme Site URL `https://projetos.peosistemas.com.br`.

## Limites
Resend grátis: 3.000 e-mails/mês e 100/dia, suficiente até as primeiras vendas.
