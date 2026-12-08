-- =====================================================================
-- Dispensar avisos individuais do checklist automático
-- =====================================================================
-- Alguns avisos não se aplicam a certos itens por natureza (ex: "sem
-- foto de comprovação" não faz sentido para um item de frete, que não é
-- um objeto fotografável). Em vez de desligar o tipo de aviso pra todo
-- mundo, guarda-se quais avisos ESPECÍFICOS (por projeto + chave do
-- aviso) foram dispensados — o mesmo tipo de aviso continua funcionando
-- normalmente para os demais itens.

create table public.dismissed_pendencies (
  id            uuid primary key default uuid_generate_v4(),
  project_id    uuid not null references public.projects(id) on delete cascade,
  pendency_key  text not null,   -- mesma chave usada no cálculo do aviso (ex: 'foto-<item_id>')
  dismissed_by  uuid references public.profiles(id),
  dismissed_at  timestamptz not null default now(),
  unique (project_id, pendency_key)
);

comment on table public.dismissed_pendencies is 'Avisos individuais do checklist automático que foram dispensados manualmente — filtrados no cálculo das pendências.';

create index idx_dismissed_pendencies_project on public.dismissed_pendencies(project_id);

alter table public.dismissed_pendencies enable row level security;

create policy "dismissed_pendencies_select" on public.dismissed_pendencies
  for select using (auth.role() = 'authenticated');
create policy "dismissed_pendencies_write" on public.dismissed_pendencies
  for all using (public.is_staff()) with check (public.is_staff());
