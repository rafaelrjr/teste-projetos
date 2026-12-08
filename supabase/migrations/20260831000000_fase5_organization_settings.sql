-- =====================================================================
-- Configurações — dados da instituição (para relatórios e sidebar)
-- =====================================================================
-- Linha única (singleton) com os dados institucionais que aparecem nos
-- relatórios emitidos e na sidebar do sistema.

create table public.organization_settings (
  id            uuid primary key default uuid_generate_v4(),
  company_name  text not null default 'Asilo Dom Bosco',
  cnpj          text,
  address       text,
  phone         text,
  logo_path     text,       -- caminho no bucket público 'organization-assets'
  updated_at    timestamptz not null default now(),
  updated_by    uuid references public.profiles(id)
);

comment on table public.organization_settings is 'Dados institucionais (razão social, CNPJ, endereço, logo) usados nos relatórios e na sidebar. Deve ter apenas uma linha.';

create trigger set_updated_at_organization_settings
  before update on public.organization_settings
  for each row execute procedure extensions.moddatetime(updated_at);

alter table public.organization_settings enable row level security;

create policy "organization_settings_select" on public.organization_settings
  for select using (auth.role() = 'authenticated');
create policy "organization_settings_write" on public.organization_settings
  for all using (public.is_staff()) with check (public.is_staff());

-- Linha inicial (singleton) — a aplicação sempre faz UPDATE nesta linha,
-- nunca cria uma segunda.
insert into public.organization_settings (company_name) values ('Asilo Dom Bosco');

-- ---------------------------------------------------------------------
-- Bucket PÚBLICO para a logo (precisa ser público para aparecer direto
-- na sidebar e no relatório sem gerar link assinado a cada carregamento)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('organization-assets', 'organization-assets', true)
on conflict (id) do nothing;

create policy "organization_assets_select" on storage.objects
  for select using (bucket_id = 'organization-assets');
create policy "organization_assets_write" on storage.objects
  for insert with check (bucket_id = 'organization-assets' and public.is_staff());
create policy "organization_assets_update" on storage.objects
  for update using (bucket_id = 'organization-assets' and public.is_staff());
create policy "organization_assets_delete" on storage.objects
  for delete using (bucket_id = 'organization-assets' and public.is_staff());

-- ---------------------------------------------------------------------
-- Permissões extras em profiles — necessárias para o admin conseguir
-- criar/editar o cadastro de outros usuários pela tela de Configurações.
-- (profiles_select e profiles_update_self já existiam desde a Fase 1)
-- ---------------------------------------------------------------------
create policy "profiles_insert_admin" on public.profiles
  for insert with check (public.is_staff());
create policy "profiles_update_admin" on public.profiles
  for update using (public.is_staff());
