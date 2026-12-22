-- Interessados captados pela landing page (Peo Sistemas). Sem políticas: só o painel do dono (service role) lê e grava.
create table if not exists public.leads (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  email        text not null,
  phone        text,
  institution  text,
  message      text,
  consent      boolean not null default false,
  source       text,
  created_at   timestamptz not null default now()
);
create index if not exists leads_created_at on public.leads (created_at desc);
create index if not exists leads_email_created on public.leads (lower(email), created_at desc);
alter table public.leads enable row level security;
