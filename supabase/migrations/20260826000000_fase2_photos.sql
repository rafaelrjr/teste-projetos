-- =====================================================================
-- Fase 2 (bloco 2) — Fotos de comprovação
-- =====================================================================
-- Fotos de equipamentos/obras adquiridos com recurso do projeto — usadas
-- na prestação de contas (antes/durante/depois) e no futuro botão
-- "Gerar comprovação do item" (Fase 3). Arquivos ficam no mesmo bucket
-- 'project-documents' já criado, em subpasta /photos.

create type photo_context as enum ('antes', 'durante', 'depois', 'sem_contexto');

create table public.project_photos (
  id                uuid primary key default uuid_generate_v4(),
  project_id        uuid not null references public.projects(id) on delete cascade,
  budget_item_id    uuid references public.budget_items(id) on delete set null,
  file_path         text not null,
  caption           text,
  context           photo_context not null default 'sem_contexto',
  uploaded_by       uuid references public.profiles(id),
  uploaded_at       timestamptz not null default now()
);

comment on table public.project_photos is 'Fotos de comprovação (equipamentos, obras) vinculadas a um projeto e, opcionalmente, a um item de orçamento específico.';

create index idx_project_photos_project on public.project_photos(project_id);
create index idx_project_photos_budget_item on public.project_photos(budget_item_id);

alter table public.project_photos enable row level security;

create policy "project_photos_select" on public.project_photos
  for select using (auth.role() = 'authenticated');
create policy "project_photos_write" on public.project_photos
  for all using (public.is_staff()) with check (public.is_staff());
