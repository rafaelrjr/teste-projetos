-- Chamados: pedidos de melhoria, sugestões, adaptações e envio de modelos de prestação de contas.
create table if not exists public.tickets (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  created_by      uuid references auth.users(id) on delete set null,
  kind            text not null default 'melhoria'
                  check (kind in ('melhoria','sugestao','adaptacao','problema','modelo')),
  title           text not null,
  description     text not null,
  status          text not null default 'novo'
                  check (status in ('novo','em_analise','aprovado','em_desenvolvimento','concluido','recusado')),
  owner_note      text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists tickets_org_created on public.tickets (organization_id, created_at desc);

create table if not exists public.ticket_files (
  id              uuid primary key default gen_random_uuid(),
  ticket_id       uuid not null references public.tickets(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  file_path       text not null,
  file_name       text not null,
  size_bytes      bigint not null default 0,
  created_at      timestamptz not null default now()
);
create index if not exists ticket_files_ticket on public.ticket_files (ticket_id);

alter table public.tickets enable row level security;
alter table public.ticket_files enable row level security;

drop policy if exists tickets_select on public.tickets;
create policy tickets_select on public.tickets for select to authenticated
  using (organization_id = public.current_org_id());
drop policy if exists tickets_insert on public.tickets;
create policy tickets_insert on public.tickets for insert to authenticated
  with check (organization_id = public.current_org_id() and created_by = auth.uid());
drop policy if exists ticket_files_select on public.ticket_files;
create policy ticket_files_select on public.ticket_files for select to authenticated
  using (organization_id = public.current_org_id());
-- Atualizações e anexos são feitos só pelo servidor (service role), depois de conferir quem pediu.

insert into storage.buckets (id, name, public)
values ('tickets', 'tickets', false)
on conflict (id) do nothing;
