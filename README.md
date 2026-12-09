# Peo Projetos

Elaboração, acompanhamento, execução e prestação de contas de projetos
(emendas parlamentares, termos de fomento/colaboração, parcerias privadas)
para organizações da sociedade civil. **Multi-instituição**: cada organização
tem seus próprios dados, usuários, marca (nome/logo) e listas de opções.
A primeira instituição é o Asilo Dom Bosco.

## Stack

Next.js (App Router) + TypeScript + Tailwind + shadcn/ui (a integrar) + Supabase
(Postgres, Auth, Storage) + Vercel.

## Como rodar

1. Instale as dependências:
   ```bash
   npm install
   ```

2. Crie um projeto no [Supabase](https://supabase.com) (plano free serve para começar).

3. Aplique as migrations no seu projeto Supabase, **na ordem dos nomes dos
   arquivos** (todas começam com data — de `20260823` até `20261204`; a última, `..010000_grants.sql`, libera o acesso das tabelas à API do Supabase — sem ela, projetos novos dão "permission denied for table"):
   - Pelo SQL Editor do painel: abra cada arquivo dentro de
     `supabase/migrations/`, um de cada vez, cole o conteúdo e clique em
     "Run". A última, `20261204000000_multi_tenant.sql`, transforma o sistema em
     multi-instituição — os dados que já existem viram a organização nº 1.
   - Ou via CLI: `supabase db push` (se estiver usando o Supabase CLI
     local) — aplica todas de uma vez, na ordem certa, automaticamente.
   - Resumo do que cada uma faz está no changelog no fim deste arquivo.

4. Copie `.env.local.example` para `.env.local` e preencha com a URL, a
   **anon key** e a **service role key** do seu projeto Supabase (Project
   Settings > API — as três estão na mesma tela). A service role key é
   necessária para o menu Configurações > Usuários funcionar (criar login
   de novas pessoas); sem ela, o resto do sistema funciona normalmente,
   só a criação de usuários pela tela fica indisponível. Preencha também
   `GEMINI_API_KEY` com a chave gratuita do Google AI Studio
   (aistudio.google.com/apikey) — necessária para a Análise por IA e o
   Gerador de projetos (Fase 4); sem ela, só essas duas funções de IA
   ficam indisponíveis.
   **Nunca cole nenhuma dessas chaves em chat, e-mail ou mensagem — elas
   só devem existir no `.env.local` e nas variáveis de ambiente do
   Vercel. Se alguma já foi exposta, gere uma nova e revogue a antiga.**

5. Crie o **primeiro** usuário manualmente — esse passo continua sendo
   pelo painel do Supabase mesmo (Authentication > Users), porque
   precisa de pelo menos um admin já existindo para criar os demais pela
   tela do sistema. Depois insira uma linha correspondente em
   `public.profiles` com `role = 'admin'`. **A partir daí**, os próximos
   usuários (equipe, outros gestores) podem ser criados direto em
   Configurações > Usuários dentro do próprio sistema — não precisa mais
   voltar ao painel do Supabase para isso.

6. (Opcional, recomendado) Gere os tipos reais do banco, substituindo o
   placeholder em `lib/types/database.ts`:
   ```bash
   npm run db:types
   ```
   (ajuste `SEU_PROJECT_ID` no script `db:types` do `package.json` antes)

7. Rode o projeto:
   ```bash
   npm run dev
   ```

## Multi-instituição (multi-tenant)

- Cada instituição é uma linha em `organizations`; todo usuário pertence a UMA.
- Toda tabela tem `organization_id` (preenchido automaticamente com a
  organização de quem está logado) e as regras de segurança (RLS) só deixam
  ver/alterar linhas da própria organização. Arquivos (Storage) seguem a
  mesma regra, via o ID do projeto no começo do caminho.
- **Marca dinâmica**: nome e logo vêm de Configurações > Dados da instituição
  e aparecem no login, sidebar, aba do navegador, relatórios e declarações.
  Antes de logar, a organização é identificada pelo endereço: domínio próprio
  (`organizations.custom_domain`), subdomínio (`cliente.SEU-DOMINIO`, com
  `NEXT_PUBLIC_BASE_DOMAIN` definido) ou, se só existir uma organização,
  ela mesma. O campo "Sobre a instituição" alimenta os textos da IA.
- **Listas e vocabulário** (Configurações > Listas e vocabulário): tipos de
  instrumento, categorias de item, tipos de documento, fontes de recurso e
  status são cadastráveis por organização. Itens não são apagados, só
  desativados (projetos antigos continuam legíveis).
- **Backup/restauração** são por organização (um backup só contém os dados
  e arquivos da instituição que o gerou). A rotina diária percorre todas as
  organizações com backup programado ligado.
- Limitação conhecida: um e-mail só pode existir em UMA organização (o login
  do Supabase Auth é global).

### Criar uma nova instituição (por enquanto manual — o cadastro automático vem na Fase 3)

1. No SQL Editor: `select public.create_organization('Nome da Instituição', 'slug-do-cliente');`
   (cria a organização, as configurações e as listas padrão). Anote o ID devolvido.
2. Painel do Supabase > Authentication > Users: crie o login do primeiro administrador.
3. `insert into public.profiles (id, full_name, role, organization_id)
   values ('<id do usuário>', 'Nome', 'admin', '<id da organização>');`
4. O administrador entra, preenche Configurações (nome, logo, "sobre a
   instituição") e cria os demais usuários pela própria tela.

### Testar o isolamento

Depois de aplicar a migration `20261204000000_multi_tenant.sql`, rode
`supabase/tests/isolamento_entre_organizacoes.sql` no SQL Editor (ele desfaz
tudo ao final). Deve terminar com `OK: isolamento validado`.

## Como funciona o checklist automático de pendências

Não é um campo que alguém marca manualmente — é calculado toda vez que a
página carrega, comparando o que já foi cadastrado:

- Vigência do projeto perto do fim (≤15 dias = urgente, ≤30 dias = atenção)
- Item de orçamento com execução registrada mas sem NF vinculada
- NF cadastrada mas ainda sem pagamento registrado
- Item executado sem foto de comprovação anexada
- Requisito do edital marcado como "pendente" (esses continuam sendo
  cadastrados manualmente — o que é automático é o cruzamento, não a
  extração da regra em si, que fica para a Fase 4)

A lógica fica em `lib/actions/pendencias.ts` — é o lugar certo para
ajustar os prazos (`URGENT_DAYS`, `WARNING_DAYS`) ou adicionar novas
regras de pendência conforme a rotina real da instituição for mostrando
o que falta checar.

## Como funciona a Análise por IA

Usa o Google Gemini (gratuito, chave em `GEMINI_API_KEY`) — o modelo lê o
PDF diretamente (não precisamos de biblioteca separada de extração de
texto). O prompt instrui a IA a se basear apenas no que está escrito no
documento, nunca inventar regras, e sempre citar a origem quando possível.
As sugestões aparecem para revisão — cada uma pode ser editada, aceita ou
descartada individualmente antes de virar um requisito salvo no banco.
Só funciona com documentos em PDF (a maioria dos editais/termos já é PDF;
Word e imagem ficam de fora nesta primeira versão). A lógica está em
`lib/actions/ia.ts` e o prompt em `EXTRACTION_PROMPT`, caso precise
ajustar o que a IA procura no documento.

O **Gerador de projetos** (`/projetos/gerar`, lógica em
`lib/actions/gerador-projeto.ts`) segue o mesmo princípio: a IA só usa o
que está nos documentos anexados e nas diretrizes que você preencher, e
qualquer inconsistência detectada (ex: valor pedido acima do limite do
edital) é sinalizada como aviso, nunca corrigida silenciosamente. O
rascunho gerado fica salvo no projeto (coluna `ai_draft`) e pode ser
revisado a qualquer momento na própria página do projeto.

## Visual

O visual segue a mesma identidade do Sistema de Portaria: sidebar escura
(`#1B2436`) com item ativo em azul (`#3B82F6`), cards de destaque do
dashboard com gradiente colorido, e o restante da interface em tons claros
com cantos arredondados. As cores ficam centralizadas em
`tailwind.config.ts` (`sidebar`, `brand`, `status`, gradientes
`bg-gradient-*`) — para ajustar o tom de qualquer cor, é só mudar ali.

## O que já está implementado (Fase 1)

- Autenticação (login/logout) e proteção de rotas via middleware
- Cadastro e listagem de projetos (ficha mestre)
- Página de detalhe do projeto com resumo financeiro, itens de orçamento,
  requisitos/regras do edital e documentos-base
- Upload de documentos-base (PDF, imagem ou Word, até 10MB) direto para o
  Supabase Storage, com download via link temporário (assinado, expira em
  5 min) e exclusão
- Cadastro, edição da execução e exclusão de itens de orçamento
  diretamente na página do projeto
- Notas fiscais vinculadas ao projeto (e opcionalmente a um item do
  orçamento), com upload do arquivo da NF, registro de pagamento
  (data + comprovante) e status visual (pendente/pago)
- Fotos de comprovação (equipamentos/obras), com contexto
  (antes/durante/depois), vínculo opcional a um item do orçamento, e
  galeria com miniaturas
- Contas bancárias do projeto (corrente e/ou investimento) com extratos
  anexados por período
- Checklist automático de pendências por projeto (vigência perto do fim,
  item executado sem NF, NF sem pagamento registrado, item sem foto de
  comprovação, requisito do edital pendente) — calculado a partir do que
  já está cadastrado, sem marcação manual
- Centro de pendências no dashboard, consolidando os pontos mais urgentes
  de todos os projetos ativos, com link direto para cada projeto
- Linha do tempo do projeto — eventos (documentos, NFs, pagamentos,
  fotos, extratos) organizados cronologicamente, sem cadastro manual
- Relatório de execução em página imprimível (`/relatorio/[id]`) — usa a
  função "Imprimir" do navegador para salvar como PDF, sem depender de
  biblioteca externa de geração de PDF
- Gerador de etiquetas configurável (`/etiquetas/[id]`) — escolhe quais
  campos aparecem (código, TR, termo, numeração de patrimônio), quantidade
  por item, e imprime em grade
- Análise por IA (Fase 4): dentro do projeto, escolhe um documento-base em
  PDF já anexado, a IA (Google Gemini, gratuito) lê o arquivo e sugere
  requisitos de conformidade com a origem citada. Nada é salvo
  automaticamente — cada sugestão pode ser editada, aceita ou descartada
  antes de virar um requisito de verdade
- Gerador de projetos por IA (Fase 4) — `/projetos/gerar`: anexa vários
  documentos em PDF de uma vez (mesmo de pastas diferentes — clique
  "Adicionar arquivos" quantas vezes precisar), informa diretrizes, a IA
  escreve um rascunho completo seguindo a estrutura de edital padrão
  (objeto, descrição da realidade, justificativa, objetivos, metas,
  indicadores, execução/aferição de metas, plano de aplicação e
  cronograma de desembolso), sugere itens de orçamento (revisáveis por
  checkbox antes de criar o projeto) e aponta inconsistências
- QR Code nas etiquetas — cada etiqueta pode incluir um QR Code (agora
  clicável na tela e com margem de silêncio correta para escanear bem)
  que abre a página do projeto direto no item correspondente
- Etiquetas com tamanho configurável (padrão 80x30mm) e modo dedicado
  para impressora térmica (uma por página, no tamanho físico exato — sem
  sobreposição, corrigido) ou grade em folha A4; a configuração escolhida
  fica salva no navegador como padrão
- Editar projeto (código, título, objeto, datas, valores etc.) e editar
  itens de orçamento já cadastrados (nome, categoria, quantidade e valor
  previstos) — para corrigir cadastros feitos por engano
- Popup de pendências no dashboard — toca no card "Pendências" para ver a
  lista completa, não só as principais
- Busca na listagem de projetos (código, título, valor, status, fonte)
- Menu Configurações (`/configuracoes`, restrito a administradores):
  cadastro de novos usuários com login/senha, definição de papel
  (admin/gestor/colaborador), e dados institucionais (razão social,
  CNPJ, endereço, telefone, logo) que aparecem no cabeçalho dos
  relatórios e na sidebar do sistema inteiro
- Dashboard com filtro por ano: total de projetos, valor aprovado, valor
  executado, distribuição por status e por fonte de recurso
- Schema completo do banco (RLS incluída) em `supabase/migrations/`

## O que fica como próximo ciclo de melhoria (não bloqueia o uso)

O núcleo das 5 fases planejadas está implementado, incluindo os ajustes
do primeiro ciclo de testes reais. Os itens abaixo são refinamentos que
fazem mais sentido depois de mais um tempo de uso, com casos concretos
guiando o que priorizar:

- Indicadores avançados no dashboard (ex: tempo médio de execução,
  histórico comparativo entre anos)
- Relatórios em formatos adicionais além da impressão/PDF do navegador
  (ex: exportação para planilha)
- Troca de senha própria pelo usuário dentro do sistema (hoje um usuário
  novo recebe uma senha provisória criada pelo admin; a troca usa o
  "esqueci minha senha" do login)
- Automações mais elaboradas (ex: envio de e-mail automático quando uma
  pendência fica urgente) — hoje o alerta é só visual, dentro do sistema

## Riscos técnicos conhecidos

- **Storage do Supabase (free tier = 1GB)**: o maior consumo virá de fotos
  de comprovação. Comprimir/redimensionar no upload antes de subir.
- Upload de arquivo em Server Actions tem limite configurado em 10MB em
  `next.config.js` — ajustar se necessário para PDFs grandes.
- **Uso da IA (Gemini)**: o limite gratuito diário é generoso para o
  volume esperado (alguns editais por mês), mas se o uso crescer muito,
  vale acompanhar o painel do Google AI Studio para não estourar o limite
  do dia.

## Próximos passos sugeridos

1. Gerar uma nova chave do Gemini (revogue a antiga, se já foi
   compartilhada em algum chat) em aistudio.google.com/apikey
2. Rodar as oito migrations e validar todo o fluxo ponta a ponta: criar
   um projeto (manualmente ou via gerador de IA) → documentos → orçamento
   → NF/pagamento → fotos → contas bancárias → requisitos → checklist de
   pendências → timeline → relatório → etiquetas com QR Code
3. Usar o sistema por um tempo real e deixar os itens de
   "próximo ciclo de melhoria" acima priorizados pelo que realmente fizer
   falta no dia a dia

## Changelog — correções após o primeiro teste real

- **Atualização automática**: telas de documentos, fotos, notas fiscais,
  itens de orçamento e contas bancárias agora refletem o que você acabou
  de salvar sem precisar recarregar a página (o bug era um estado local
  em cada componente que não sincronizava com dados novos do servidor)
- **Comprovante de pagamento**: agora tem botão de download próprio na
  lista de notas fiscais, separado do botão de baixar a NF
- **"Executado" automático**: deixou de ser um campo editado manualmente
  e passou a ser calculado por um trigger no banco, somando as notas
  fiscais vinculadas a cada item — atualiza sozinho em qualquer tela
- **Tipo de termo**: novo campo selecionável (Termo de Fomento, Termo de
  Colaboração, Convênio, Contrato, Acordo de Cooperação, Outro),
  reaproveitado na etiqueta junto com o número
- **Etiquetas**: ganharam opção de mostrar o título do projeto e,
  principalmente, tamanho configurável — inclui modo "impressora
  térmica" (uma etiqueta por página, no tamanho físico exato) pensado
  para a Elgin L42DT, além do modo grade em folha A4
- **Gerador de projetos**: já aceitava múltiplos PDFs (edital + lei +
  termo de referência etc.) desde o início — só faltava deixar isso
  claro na tela, o que foi adicionado
- **Requisitos do projeto**: o cadastro manual estava mesmo faltando —
  agora tem formulário completo, com status clicável para alternar entre
  pendente/atendido/não aplicável
- **Modelo do Gemini**: atualizado de `gemini-2.5-flash` (descontinuado)
  para `gemini-3.6-flash`

## Changelog — décima quarta rodada

- **Numeração de patrimônio persistente**: antes, o número de patrimônio
  das etiquetas sempre reiniciava do 1 ao abrir a tela de novo. Agora
  cada projeto guarda "qual é o próximo número" — a tela já abre
  sugerindo o número certo, e ele avança sozinho depois de imprimir. Dá
  pra editar esse número manualmente a qualquer momento (ex: pra
  reimprimir uma etiqueta específica) e desligar o avanço automático
  nesses casos, pra não "gastar" um número da sequência à toa

## Changelog — décima terceira rodada

- **Erro ao anexar foto pelo celular, corrigido**: a leitura de metadado
  EXIF (data da foto) estava importada de forma "fixa" no topo do
  arquivo — se a biblioteca falhasse ao carregar em algum navegador
  específico (comum em fotos de iPhone, por causa do formato HEIC),
  isso podia travar a tela inteira. Agora o carregamento é dinâmico e
  protegido: se falhar por qualquer motivo, a foto sobe sem a data
  estampada, mas o envio nunca é interrompido

## Changelog — décima segunda rodada

- **Foto com vários itens = uma linha só (não mais duplicada)**: ao
  marcar vários itens numa mesma foto, antes o sistema criava um
  registro por item no banco (todos apontando pro mesmo arquivo — o
  arquivo em si não duplicava, mas o registro sim). Agora é uma única
  linha por foto, com a lista de itens guardada como anotação — mais
  simples e mais correto. Migration consolida automaticamente as fotos
  que já tinham sido cadastradas dessa forma antiga. Também foi
  adicionada a opção de editar depois quais itens uma foto documenta
  (ícone de lápis, aparece ao passar o mouse/tocar na foto)

## Changelog — décima primeira rodada

- **Cadastro de conta sem exigir extrato**: agora dá pra clicar em
  "Cadastrar conta / anexar extrato", preencher só Banco/Agência/Conta e
  salvar — sem precisar ter o arquivo do extrato em mãos naquele
  momento. Quando o extrato chegar, é só clicar no ícone de upload (↑) ao
  lado da conta e anexar. Se preferir, ainda dá pra fazer tudo de uma vez
  só (dados do banco + período + arquivo), como antes
- Lembrete: se o erro "Could not find the table 'public.X' in the schema
  cache" aparecer para qualquer tabela, é sinal de uma migration ainda
  não rodada no Supabase — confira a lista de migrations abaixo e rode
  as que estiverem faltando, na ordem dos nomes dos arquivos

## Changelog — décima rodada

- **Agência e número da conta — de volta no formulário**: na
  simplificação dos extratos bancários (rodada 5), as colunas de
  agência e número da conta continuaram existindo no banco, mas eu
  esqueci de deixá-las visíveis no formulário — só "Banco" aparecia.
  Corrigido: agora os três campos (Banco, Agência, Nº da conta) aparecem
  juntos ao anexar o extrato, todos opcionais. Também foi adicionada a
  opção de editar esses três campos depois, em qualquer extrato já
  anexado (ícone de lápis)

## Changelog — nona rodada

- **Dispensar avisos individuais do checklist**: cada aviso (dashboard e
  dentro do projeto) ganhou um "×" para dispensar — útil pra casos como
  "frete" ou "serviço" que nunca vão ter foto de comprovação, mas sem
  desligar aquele tipo de aviso pros itens que realmente precisam. Cada
  dispensa é específica daquele projeto + aviso, guardada no banco (tabela
  `dismissed_pendencies`). Dentro da página do projeto, um link "N
  aviso(s) dispensado(s)" mostra o que foi ocultado e permite restaurar

## Changelog — oitava rodada

- **Máscara de moeda em todos os campos de valor**: os campos de
  digitação de valores (aprovado, contrapartida, valor unitário do item,
  valor da NF etc.) agora formatam sozinhos como "R$ 1.234,56" enquanto
  você digita — antes só as telas de EXIBIÇÃO (relatórios, listas)
  tinham essa formatação; os campos de ENTRADA eram números comuns.
  Componente novo reutilizável em `components/ui/currency-input.tsx`
- **Fotos — data real da foto, não a do envio**: ao anexar uma foto de
  comprovação, se o arquivo tiver a data em que foi tirada (metadado
  EXIF da câmera/celular), essa data é estampada automaticamente no
  canto inferior direito da imagem, antes do envio. Prints de tela ou
  imagens editadas geralmente não têm esse metadado — nesse caso, a foto
  é enviada sem marca (em vez de estampar uma data errada). Processamento
  acontece no navegador da pessoa, antes do upload — nenhuma biblioteca
  paga ou serviço externo envolvido

## Changelog — sétima rodada

- **Editar pagamento de nota fiscal**: antes, uma vez marcada como paga,
  não dava para corrigir a data nem trocar o comprovante. Agora o mesmo
  ícone (💲) abre o formulário de edição quando a NF já está paga —
  permite ajustar a data e substituir o arquivo do comprovante. Também
  foi adicionada a opção "Reverter para pendente", para o caso de ter
  marcado como paga por engano


## Changelog — sexta rodada

- **Etiquetas — página em branco antes/depois, corrigido**: no modo
  impressora térmica, o CSS aplicava quebra de página até depois da
  ÚLTIMA etiqueta (gerando uma página extra em branco no fim) e o
  container de tela mantinha margem/preenchimento que confundia a
  paginação (gerando uma página em branco no início). Os dois foram
  corrigidos
- **Fotos — vários itens de uma vez**: igual às notas fiscais, agora dá
  pra marcar (checkbox) vários itens relacionados numa mesma foto — o
  arquivo é enviado uma única vez, só o vínculo é multiplicado
- **Nota fiscal — item "Outro" para o que não estava previsto**: ao
  vincular itens a uma NF (tanto no cadastro quanto depois, na lista), a
  lista de itens agora tem uma opção "+ Outro (item não previsto)" — ao
  escolher, abre um campo pra descrever o item, quantidade e valor, e o
  sistema cria esse item no orçamento na hora, já vinculado à NF
- **Emenda parlamentar — número dedicado**: ao escolher "Emenda
  Parlamentar" como fonte de recurso no cadastro do projeto, aparece um
  campo opcional para o número da emenda. Ele pode ser incluído na
  etiqueta (nova opção de configuração) e aparece também no relatório e
  na página pública de verificação
- **Diagnóstico de erro 404 nas páginas de projeto**: identificada uma
  causa provável — se uma migration for aplicada no banco sem o código
  correspondente estar publicado (ou vice-versa), uma consulta pode
  falhar e isso virava um "404 - página não encontrada" genérico e
  enganoso. Agora o erro real é registrado nos Runtime Logs da Vercel
  (Deployments > [deploy] > Runtime Logs), facilitando bem mais
  descobrir a causa real da próxima vez que algo parecido acontecer

## Changelog — quinta rodada

- **Extrato bancário simplificado, sem "conta" separada**: a pedido, a
  ideia de cadastrar uma conta bancária antes de anexar o extrato foi
  removida. Agora é uma única lista de extratos, e cada anexo tem um
  seletor simples "Conta corrente" ou "Conta investimento" — sem etapa
  extra nenhuma. A tabela `bank_accounts` foi removida do banco; o tipo
  e o nome do banco (opcional) ficam direto no extrato
- Página pública de verificação e checklist de pendências atualizados
  para o novo formato

## Changelog — quarta rodada

- **Extrato bancário, atalho direto**: novo botão "Anexar extrato (corrente
  ou investimento)" na seção bancária do projeto — escolhe o tipo ali
  mesmo, na hora, sem precisar cadastrar a conta manualmente antes. Se o
  projeto ainda não tiver uma conta daquele tipo, ela é criada
  automaticamente (dá pra editar o nome do banco depois)
- **Relatório impresso — "Objeto" reorganizado**: antes disputava espaço
  igual às outras 3 caixinhas (Vigência, Aprovado, Executado), o que
  ficava desproporcional para um texto mais longo. Agora tem linha
  própria, largura total, com as informações numéricas organizadas
  embaixo
- **QR Code das etiquetas — página pública restrita a ESTE projeto,
  somente leitura (correção de segurança importante, depois refinada a
  pedido)**: antes, o QR Code levava para dentro do sistema logado — quem
  escaneasse a etiqueta caía numa tela de login (se não estivesse
  logado) ou, pior, se o celular de alguém da equipe já estivesse
  logado, abria acesso total e editável ao sistema inteiro. Agora o QR
  Code aponta para uma página pública nova (`/verificar/[projeto]`), sem
  exigir login, mostrando o projeto completo — itens do orçamento com
  quantidades e valores, notas fiscais e comprovantes, extratos
  bancários, fotos de comprovação e documentos anexados — pensada para
  um auditor conseguir conferir tudo sem precisar de acesso ao sistema.
  Mas é estritamente restrita a ESSE projeto (nunca dá acesso a outro
  projeto ou à lista geral) e 100% somente leitura — nenhum botão de
  editar, excluir ou anexar em lugar nenhum da página. Decisão
  consciente de transparência da instituição, não um vazamento acidental

## Changelog — terceira rodada: notas fiscais com múltiplos itens

- **Uma NF agora pode cobrir vários itens do orçamento**: antes, cada
  nota fiscal só linkava a UM item — na prática, uma NF quase sempre
  cobre vários itens diferentes, e um comprovante de pagamento cobre uma
  NF inteira (que por sua vez pode cobrir vários itens). O modelo mudou:
  a NF virou o "cabeçalho" (fornecedor, número, data, valor total,
  arquivo, pagamento) e uma nova tabela `invoice_items` guarda o
  detalhamento — quantidade e valor de cada item que aquela NF está
  cobrindo
- **Baixa automática de verdade**: `quantity_executed` (execução física)
  deixou de ser editada manualmente e passou a ser, assim como o valor
  já era, calculada automaticamente — a soma dos lançamentos em
  `invoice_items` de cada item. Vincular um item a uma NF com
  quantidade/valor já dá baixa nele, dos dois lados (físico e
  financeiro), numa única ação
- **Ao cadastrar a NF**, agora dá para vincular quantos itens forem
  necessários direto no mesmo formulário (botão "Vincular item"), cada
  um com sua própria quantidade e valor unitário
- **Na lista de notas fiscais**, cada NF pode ser expandida (clique nela)
  para ver quais itens estão vinculados, remover um vínculo, ou
  adicionar mais um item depois (caso tenha esquecido algum na hora do
  cadastro)
- Migração de dados: notas fiscais já cadastradas antes dessa mudança
  foram convertidas automaticamente para o novo formato (1 lançamento
  por NF, com o valor real preservado; a quantidade foi assumida como 1
  por não existir esse dado no modelo antigo — revise manualmente se
  quiser mais precisão nesses casos antigos)

## Changelog — segunda rodada, após mais uso real

- **Popup de pendências**: o card "Pendências" do dashboard agora é
  clicável e abre a lista completa (antes só mostrava as 6 principais na
  seção de baixo, sem forma de ver todas)
- **Editar projeto**: novo botão "Editar" na página do projeto — antes
  só dava para cadastrar, nunca corrigir código, título, objeto, datas,
  valores etc. depois de criado
- **Editar itens de orçamento**: novo ícone de lista ao lado do item,
  para corrigir nome, categoria, quantidade e valor previstos cadastrados
  por engano (antes só dava para editar a quantidade executada)
- **Etiquetas sobrepostas em A4 — corrigido**: a causa era o tamanho da
  etiqueta em milímetros brigando com a grade de colunas do Tailwind; a
  grade agora usa o tamanho real da etiqueta para calcular quantas cabem
  por linha, então não tem mais sobreposição
- **Tamanho padrão das etiquetas**: alterado para 80x30mm (era 50x30mm)
- **QR Code**: aumentado, com margem de silêncio correta para escanear
  bem, e clicável na tela (abre a página do item numa nova aba) para
  testar sem precisar de celular
- **Configuração de etiquetas salva como padrão**: fica guardada no
  navegador — a próxima vez que abrir o gerador (mesmo em outro
  projeto), já vem com a mesma configuração
- **Gerador de projetos — arquivos de pastas diferentes**: em vez de um
  único seletor de arquivos, agora tem botão "Adicionar arquivo(s)" que
  pode ser clicado várias vezes, permitindo escolher de pastas diferentes
  a cada clique
- **Gerador de projetos — campos completos**: o rascunho gerado agora
  segue a estrutura padrão de edital (título, datas de início/fim,
  objeto, descrição da realidade, justificativa, objetivo geral,
  objetivos específicos, metas, indicadores, execução e cumprimento das
  metas, método de aferição, plano de aplicação e cronograma de
  desembolso), e a IA também sugere itens de orçamento (revisáveis por
  checkbox) que já entram cadastrados quando o projeto é criado
- **Busca de projetos**: nova barra de busca na listagem, filtra por
  código, título, valor, status ou fonte de recurso
- **Menu Configurações (novo)**: tela restrita a administradores para
  criar login/senha de novos usuários (com papel admin/gestor/
  colaborador) e cadastrar dados institucionais (razão social, CNPJ,
  endereço, telefone, logo) — a logo passa a aparecer na sidebar do
  sistema inteiro e no cabeçalho dos relatórios emitidos


## Changelog — multi-instituição (Fase 1 da comercialização)

- **Multi-tenant**: nova tabela `organizations`, `organization_id` em todas as
  tabelas, RLS e Storage por organização; dados existentes migrados para a
  organização nº 1 (`dom-bosco`)
- **Marca dinâmica**: login, sidebar, título da aba, relatórios, declaração
  de recebimento e página pública de verificação usam nome/logo da organização
  (nada de "Asilo Dom Bosco" fixo no código)
- **Listas cadastráveis**: tipo de instrumento, categoria de item, tipos de
  documento (projeto e fornecedor) saíram de ENUMs fixos do banco para
  `vocabulary_items`; fontes de recurso e status ganharam "ativo"; tela nova
  em Configurações. O campo de emenda parlamentar aparece para qualquer fonte
  cujo nome contenha "emenda"
- **IA**: o texto "ILPI" saiu dos prompts; vem do campo "Sobre a instituição".
  O gerador usa as categorias cadastradas pela organização
- **Backup/restauração por organização**, com proteção contra restaurar dados
  de outra instituição; rotina diária atende todas as organizações
- **Segurança**: usuário não pode mais trocar a própria organização nem se
  promover a admin (antes a política `profiles_update_self` permitia mudar o
  próprio papel); registros filhos só aceitam projeto da mesma organização;
  a leitura pública das configurações da instituição foi substituída por uma
  função que expõe só nome e logo
- Logos novos são gravados em `{organização}/logo-...` (o logo antigo, na raiz
  do bucket, continua funcionando)
