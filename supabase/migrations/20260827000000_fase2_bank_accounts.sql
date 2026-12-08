-- =====================================================================
-- Fase 2 (bloco 3) — Contas e extratos bancários
-- =====================================================================
-- Diferente de NF/foto (um arquivo por lançamento), o extrato bancário
-- é tipicamente um arquivo por PERÍODO (mensal, por exemplo), por conta.
-- Por isso o modelo aqui é: uma conta bancária do projeto (corrente ou
-- investimento) tem vários extratos, cada um cobrindo um período.
--
-- Não há extração automática de lançamentos nesta fase — o extrato é só
-- anexado como comprovação; leitura de lançamento por lançamento fica
-- para uma fase futura, se necessário.

create type bank_account_type as enum ('corrente', 'investimento');

create table public.bank_accounts (
  id                uuid primary key default uuid_generate_v4(),
  project_id        uuid not null references public.projects(id) on delete cascade,
  account_type      bank_account_type not null,
  bank_name         text not null,
  agency            text,
  account_number    text,
  notes             text,
  created_at        timestamptz not null default now()
);

comment on table public.bank_accounts is 'Contas bancárias vinculadas a um projeto (corrente e/ou investimento, conforme exigido pelo termo/edital).';

create index idx_bank_accounts_project on public.bank_accounts(project_id);

create table public.bank_statements (
  id                uuid primary key default uuid_generate_v4(),
  bank_account_id   uuid not null references public.bank_accounts(id) on delete cascade,
  project_id        uuid not null references public.projects(id) on delete cascade,
  period_start      date not null,
  period_end        date not null,
  file_path         text not null,   -- arquivo no bucket 'project-documents', subpasta /statements
  notes             text,
  uploaded_at       timestamptz not null default now()
);

comment on table public.bank_statements is 'Extratos bancários anexados por período, vinculados a uma conta bancária do projeto.';

create index idx_bank_statements_account on public.bank_statements(bank_account_id);
create index idx_bank_statements_project on public.bank_statements(project_id);

alter table public.bank_accounts enable row level security;
alter table public.bank_statements enable row level security;

create policy "bank_accounts_select" on public.bank_accounts
  for select using (auth.role() = 'authenticated');
create policy "bank_accounts_write" on public.bank_accounts
  for all using (public.is_staff()) with check (public.is_staff());

create policy "bank_statements_select" on public.bank_statements
  for select using (auth.role() = 'authenticated');
create policy "bank_statements_write" on public.bank_statements
  for all using (public.is_staff()) with check (public.is_staff());
