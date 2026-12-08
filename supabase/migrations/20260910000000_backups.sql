-- =====================================================================
-- Backups do sistema (manual e programado)
-- =====================================================================

-- Bucket privado onde ficam os backups (dados + cópia dos arquivos).
-- Sem policies de propósito: só o servidor (service role) acessa.
insert into storage.buckets (id, name, public)
values ('backups', 'backups', false)
on conflict (id) do nothing;

-- Histórico dos backups (o sistema mantém só os 3 mais recentes)
create table if not exists public.backups (
  id            uuid primary key default gen_random_uuid(),
  trigger       text not null default 'manual' check (trigger in ('manual', 'automatico')),
  status        text not null default 'running' check (status in ('running', 'completed', 'failed')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  finished_at   timestamptz,
  tables_count  int not null default 0,
  rows_count    int not null default 0,
  files_total   int not null default 0,
  files_done    int not null default 0,
  bytes_total   bigint not null default 0,
  note          text
);

-- Configuração do backup programado (uma única linha)
create table if not exists public.backup_settings (
  id            int primary key default 1 check (id = 1),
  enabled       boolean not null default false,
  interval_days int not null default 7 check (interval_days between 1 and 90),
  updated_at    timestamptz not null default now()
);
insert into public.backup_settings (id) values (1) on conflict (id) do nothing;

alter table public.backups enable row level security;
alter table public.backup_settings enable row level security;

create policy "backups_admin_select" on public.backups
  for select using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'admin' and active = true)
  );

create policy "backup_settings_admin_select" on public.backup_settings
  for select using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'admin' and active = true)
  );
-- Escritas são feitas só pelo servidor (service role), depois de conferir que é admin.
