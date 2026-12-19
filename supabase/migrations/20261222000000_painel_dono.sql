-- Painel do dono do sistema: registro de tudo que ele altera nas instituições.
create table if not exists public.owner_actions (
  id               bigint generated always as identity primary key,
  owner_email      text not null,
  organization_id  uuid references public.organizations(id) on delete set null,
  action           text not null,
  details          jsonb not null default '{}'::jsonb,
  created_at       timestamptz not null default now()
);
create index if not exists owner_actions_created_idx on public.owner_actions (created_at desc);
alter table public.owner_actions enable row level security;
-- Sem políticas: só o servidor (chave de serviço) lê e grava.
