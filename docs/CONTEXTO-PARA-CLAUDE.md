# Contexto do Peo Projetos (leia primeiro numa conversa nova)

Atualizado em 26/12/2026. Este arquivo vai dentro do zip do projeto. Rafael (dono) pede: "continue de onde paramos, sem perder nada e mantendo o jeito de trabalhar".

## 1. Quem é e como trabalhamos ("o jeito")
- Rafael, Brasil, fala português. Conversa informal, objetiva. Plano gratuito do Claude, e a conta acaba rápido: **seja eficiente**, poucas perguntas, entregue.
- Ele sobe arquivos no GitHub e a Vercel faz o deploy. **Sempre entregue o projeto inteiro como zip** (`Peo-Projetos.zip`) e diga o que ele precisa fazer (subir o zip, rodar tal SQL, configurar tal variável). Se houver SQL novo, entregue também o arquivo `.sql` avulso e acrescente ao `Atualizacao-revisao-completa.sql` e ao `Banco-completo-instalacao-nova.sql`.
- "Pode seguir" = siga com o plano combinado sem pedir confirmação. Ele costuma responder "Sim", "Ok, seguimos", "Pode seguir". Sugira próximos passos numerados e uma recomendação.
- Linguagem para o usuário final: simples, leiga, sem jargão ("Pagamento em atraso", "modo consulta"). Textos curtos, ação clara no botão.
- Antes de mexer em algo grande (design novo), mostre uma amostra visual e só então aplique (foi assim no site e no mobile).
- Responda com frases curtas: o que mudou, o que ele deve fazer, limites honestos ("não testei no navegador"). Não repita o link de artefatos; não despeje código no chat.
- Ele testa no iPhone e manda capturas de tela; confira cada relato contra o código e, se o código estiver certo, suspeite que o deploy ainda não foi feito.

## 2. O produto
**Peo Projetos**: sistema multi-instituição (SaaS) de gestão de projetos, emendas e prestação de contas. Nasceu do sistema do **Asilo Dom Bosco** (cliente real, plano cortesia, presente). Marca-mãe: **Peo Sistemas** (peosistemas.com.br; contato@peosistemas.com.br; WhatsApp (47) 99640-4040). App em `projetos.peosistemas.com.br`. Negócio paralelo: Peo 3D (@peo.3d), não misturar.
- Stack: Next.js 15 (App Router, server actions), React 19, TypeScript, Tailwind, Supabase (Postgres/Auth/Storage/RLS), Vercel, Gemini (IA), Asaas (pagamentos), Resend (e-mail), PWA.
- Seguir os campos de GovGestão (Itajaí), SIGEF/SC e Transferegov (sem afirmar parceria/integração oficial; no site só "portais de emendas e transferências"). FEI/FIA são recursos de edital, não emendas.
- Identidade: Índigo #3B33D6, Noite #12123A, Âmbar #FFB400, Névoa #F3F2FB, Pedra #5E5D80, Lavanda #DAD8F0. Slogan: "Sistemas que põem o trabalho em ordem."

## 3. Planos (editáveis em /dono/planos)
- Essencial R$109: 3 usuários, 10 projetos ativos, 5 GB, sem IA. Tem plano de trabalho e metas; **sem** roteiro dos portais e impressão do projeto.
- Profissional R$169: 8 usuários, 40 projetos, 30 GB, IA 40/mês, modelos, etiquetas/QR, backup semanal, auditoria, cor da marca, subdomínio, roteiro dos portais, impressão do projeto.
- Completo R$299: 20 usuários, projetos ilimitados, 100 GB, IA 150/mês, backup diário, domínio próprio.
- Cortesia (não pública): tudo, IA 150/mês.
- Teste grátis 14 dias no Profissional, sem cartão. Terminou sem assinar → **modo consulta** (nunca apagar dados). Atraso → 7 dias de carência.
- **Anual:** `plans.price_yearly_cents` (padrão 10× o mensal; vazio/0 = não oferece), editável em /dono/planos. `subscriptions.price_cents` guarda o valor contratado. Trocar mensal↔anual recria a assinatura no Asaas com 1ª cobrança na próxima renovação (falta testar no sandbox).
- Assinar durante o teste: 1ª cobrança vence no fim do teste. Site: Essencial/Completo = "Contratar", Profissional = testar ou contratar; o pedido vai no texto do formulário. (27/12; rodar `Atualizacao-ajustes-acesso.sql`; bucket de logos já restrito.)
- Contrato por instituição (CNPJ único). Upgrade: cobrança proporcional, libera após pagamento. Downgrade: na próxima renovação.
- Mudar preço no painel vale só para novas assinaturas/trocas; assinantes antigos mantêm o valor contratado. **O site tem os preços escritos à mão** e precisa ser editado e republicado.
- Recursos por plano: `lib/billing/features.ts` (tipo `Feature`, `hasFeature`) + coluna `plans.features` (jsonb). Novo recurso = chave nova no tipo + SQL atualizando `plans` + checagem na tela (`UpgradeNotice` em páginas de impressão).

## 4. Estado atual (tudo entregue em `Peo-Projetos.zip`)
- Multi-tenant (RLS por `organization_id`), cadastro de instituições (`SIGNUP_ENABLED` desligado até a 1ª venda), painel do dono `/dono` (instituições, assinaturas, chamados, **planos e preços**), suporte/chamados, leads do site.
- Projetos: orçamento, notas fiscais, comprovantes, extratos, fotos (data/enquadramento), documentos de fornecedores, requisitos/pendências, plano de trabalho (metas, desembolsos, textos, capa, roteiro dos portais), impressão do projeto (`/proposta/[id]`), relatórios, prestação de contas (modelos), declaração de recebimento, etiquetas com QR (agora com "Concedente / parceiro"), página pública `/verificar/[projectId]` e QR curto `/v/<código>`, **página de demonstração pública `/exemplo`** (dados fictícios), importador de projetos, IA (Gemini) com cota mensal, backup (cron diário), auditoria.
- Mobile/PWA: barra inferior com "+" central, tabelas em cartões (`table-cards`), documentos que encolhem (`FitToScreen`), skeletons, instalável, **fila sem sinal** (IndexedDB) para foto, nota, comprovante, extrato e meta (`lib/offline/queue.ts`, `components/pwa/offline-sync.tsx`).
- E-mails (Resend): `lib/email/{send,templates,notify}.ts`; boas-vindas (cadastro), pagamento confirmado/atraso/cancelamento (webhook Asaas), teste terminando e encerrado (cron `/api/cron/lembretes`, 11h UTC, idempotente via `email_log`). Modelos HTML do login do Supabase em `docs/emails-supabase/`; guia em `docs/GUIA-EMAILS.md`.
- Site: `Site-Peo-Sistemas.zip` (index.html único, logos em SVG, botão "Ver uma página de exemplo" → `projetos.peosistemas.com.br/exemplo`).

## 5. Mapa rápido do código
- `app/(dashboard)/…` telas logadas; `app/(print)/…` documentos para impressão; `app/verificar`, `app/v`, `app/exemplo`, `app/cadastro`, `app/dono`, `app/api/{webhooks/asaas,cron/backup,cron/lembretes,interesse}`.
- `lib/actions/*` server actions (ex.: `notas-fiscais.ts`, `bancario.ts`, `plano.ts`, `projetos.ts`, `dono.ts`, `assinatura.ts`, `cadastro.ts`); `lib/billing/*` (features, entitlements, asaas, asaas-events); `lib/supabase/{server,admin,client}.ts`; `lib/data/request.ts` (cache por requisição); `lib/auth/owner.ts` (`OWNER_EMAILS`).
- Migrações em `supabase/migrations/` (última: `20270105000000_avisos_pagina_publica.sql`). Para banco existente rode `Atualizacao-revisao-completa.sql`; instalação nova: `Banco-completo-instalacao-nova.sql`.
- Convenções: `'use server'` só exporta funções async; ações devolvem `{error?, message?}`; erros amigáveis via `friendlyError`; só equipe (`currentUserIsStaff`) grava; modo consulta via `org_can_write`; cores via tokens `brand`, `status-ok`, `status-danger`.

## 6. Regras de segurança (sempre)
- Nunca colar chaves (Supabase, Gemini, Asaas, Resend, token do webhook) em chat, e-mail ou arquivos. `SUPABASE_SERVICE_ROLE_KEY` e `ASAAS_API_KEY` só na Vercel/.env.local. Rafael não deve enviar chaves.
- PDFs de exemplo do Dom Bosco têm dados pessoais (CPF, endereço): nunca copiar para código, seeds ou saídas.
- Chave do Gemini em conta paga (LGPD). Não afirmar parceria com GovGestão/SIGEF/Transferegov.
- Variáveis (só nomes): NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, GEMINI_API_KEY, ASAAS_API_KEY, ASAAS_BASE_URL, ASAAS_WEBHOOK_TOKEN, CRON_SECRET, OWNER_EMAILS, SIGNUP_ENABLED, LEGAL_REVIEWED, NEXT_PUBLIC_OWNER_NAME, NEXT_PUBLIC_CONTACT_EMAIL, AI_MONTHLY_LIMIT, NEXT_PUBLIC_BASE_DOMAIN, LANDING_ORIGINS, RESEND_API_KEY, RESEND_FROM, TICKETS_TO_EMAIL, NEXT_PUBLIC_SITE_URL.

## 7. Ambiente de trabalho do Claude (para repetir o processo)
- Sem rede e sem instalar pacotes; não há node_modules. Checagem: `npx --no-install tsc --noEmit -p .` e filtrar ruído de ambiente (TS2307, TS7006, TS7026, TS2503, TS2591, TS2875, TS7016, TS7031, TS7053, TS2741, TS2322, TS2366, globals.css). Nada é testado em navegador: diga isso.
- Não contornar o bloqueio de `rm -rf`: use pasta nova de staging e `zip -FS`.
- Empacotar: copiar o projeto para `stage<timestamp>/peo-projetos` e `zip -qr -FS Peo-Projetos.zip peo-projetos -x "*/node_modules/*" "*/.next/*" "*/.env.local" "peo-projetos/supabase/demo-*.sql" "*/tsconfig.tsbuildinfo"`; entregar com SendUserFile.
- Numa conversa nova a pasta de trabalho estará vazia: descompacte o zip anexado e trabalhe a partir dele.

## 8. Pendências de Rafael (lado dele)
1. **Rodar `Atualizacao-cobranca-anual.sql` antes de subir o zip.** Testar anual no Asaas sandbox (assinar anual, trocar mensal↔anual, cancelar a troca). Site ainda não mostra o preço anual.
   Subir o zip no GitHub; rodar os SQLs pendentes (`Atualizacao-introducao.sql`, `Atualizacao-capa.sql`, `Atualizacao-email-log.sql`, `Atualizacao-recursos-por-plano.sql`; ou só o `Atualizacao-revisao-completa.sql` se ainda não rodou nada disso).
2. Republicar o site (`index.html` + `assets`) e conferir logos no celular.
3. Domínio/DNS `projetos.peosistemas.com.br`; URLs de Auth no Supabase; Resend: verificar domínio, criar `RESEND_API_KEY`/`RESEND_FROM`; SMTP do Supabase com Resend e colar os modelos de `docs/emails-supabase/`.
4. Testes: importador (simulação), Asaas sandbox, teste de e-mails; confirmar `/exemplo` e "Concedente / parceiro" nas etiquetas (esta já confirmada).
5. Advogado revisa Termos e Privacidade → `LEGAL_REVIEWED`. Conta de produção do Asaas; regenerar o token do webhook após os testes. Supabase/Vercel seguem gratuitos até a 1ª venda (Pro: Supabase ~US$25, Vercel ~US$20-25; domínio ~R$40/ano; Resend grátis 3.000/mês e 100/dia; Asaas Pix/boleto R$1,99, cartão R$0,49 + 2,99%; Gemini 3.6 Flash dobra de preço em 01/01/2027).
6. Confirmar o prazo "Retornamos em até 1 dia útil" do formulário do site (texto provisório).

## 9. Próximos passos sugeridos (ordem)
1. ~~Cobrança anual e valor contratado~~ (feito em 26/12; também corrigido: boleto/cartão somava 2 períodos por pagamento).
2. ~~Cor da marca no assistente inicial~~ (feito em 26/12).
3. Redesenho mobile de outras telas que sobrarem (as principais já estão boas).
4. (feito em 26/12: excluir apaga o registro antes do arquivo; valor vazio não vira 0; item de orçamento com nota não é excluído; cor padrão Índigo. Rodar `Atualizacao-protecao-e-cor.sql`.) Restam da revisão: bucket `organization-assets` (política de listagem), campo de CEP (opcional).
5. (feito 27/12: avisos de prazo por e-mail no cron `lembretes`; CEP no endereço; página pública com seções e mensagem. Rodar `Atualizacao-avisos-e-pagina-publica.sql`.)
6. **Por último:** atualizar o manual do usuário (o atual está desatualizado: https://claude.ai/artifact/SQELqFau3VApTh9ygUZfYM) e o texto do site se os planos mudarem.
