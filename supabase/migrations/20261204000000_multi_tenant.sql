-- =====================================================================
-- MULTI-TENANT (Fase 1 da comercialização)
-- =====================================================================
-- O sistema deixa de ser de UMA instituição e passa a atender várias, com
-- dados totalmente isolados entre elas.
--
-- Como funciona:
--   * Cada instituição é uma linha em `organizations`.
--   * Todo usuário (`profiles`) pertence a UMA organização.
--   * Toda tabela de negócio ganha `organization_id`, preenchido
--     automaticamente (DEFAULT current_org_id()) com a organização de quem
--     está logado — por isso o código da aplicação quase não precisa mudar
--     nos INSERTs.
--   * As políticas RLS passam a exigir organization_id = current_org_id().
--   * Os dados existentes (Asilo Dom Bosco) viram a organização nº 1, sem
--     perder nada.
--   * Vocabulários (tipo de instrumento, categoria de item, tipos de
--     documento) deixam de ser ENUMs fixos e viram itens cadastráveis por
--     organização (`vocabulary_items`). Fontes de recurso e status de
--     projeto já eram tabelas; continuam, agora por organização.
--
-- Rode esta migration UMA vez, depois das anteriores.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Organizações
-- ---------------------------------------------------------------------
create table public.organizations (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique check (slug ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?$'),
  custom_domain text unique,                  -- ex: projetos.minhainstituicao.org.br (opcional)
  active        boolean not null default true,
  created_at    timestamptz not null default now()
);

comment on table public.organizations is 'Instituições (clientes) que usam o sistema. O slug vira o subdomínio (slug.seudominio.com.br).';

alter table public.organizations enable row level security;

-- Organização nº 1: a instituição que já usa o sistema (dados existentes migram para ela).
insert into public.organizations (id, slug)
values ('00000000-0000-4000-8000-000000000001', 'dom-bosco');

-- ---------------------------------------------------------------------
-- 2. organization_id em todas as tabelas (backfill + NOT NULL + índice)
-- ---------------------------------------------------------------------
do $$
declare
  t text;
  org uuid := '00000000-0000-4000-8000-000000000001';
begin
  foreach t in array array[
    'profiles', 'funding_sources', 'project_statuses', 'projects',
    'project_documents', 'project_requirements', 'budget_items', 'audit_logs',
    'invoices', 'invoice_items', 'project_photos', 'bank_statements',
    'dismissed_pendencies', 'supplier_documents', 'organization_settings',
    'backups', 'backup_settings'
  ] loop
    execute format('alter table public.%I add column organization_id uuid references public.organizations(id) on delete restrict', t);
    execute format('update public.%I set organization_id = %L', t, org);
    execute format('alter table public.%I alter column organization_id set not null', t);
    execute format('create index idx_%s_org on public.%I(organization_id)', t, t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 3. Funções auxiliares
-- ---------------------------------------------------------------------
-- Organização de quem está logado (nula se não houver login ou se o perfil estiver inativo).
create or replace function public.current_org_id()
returns uuid
language sql
security definer
stable
set search_path = public
as $$
  select organization_id from public.profiles
  where id = auth.uid() and active = true;
$$;

create or replace function public.is_staff()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('admin', 'gestor') and active = true
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and active = true
  );
$$;

-- Preenchimento automático de organization_id nos INSERTs feitos por usuários logados.
-- (profiles, backups e backup_settings são gravados pelo servidor com a organização explícita.)
do $$
declare t text;
begin
  foreach t in array array[
    'funding_sources', 'project_statuses', 'projects', 'project_documents',
    'project_requirements', 'budget_items', 'audit_logs', 'invoices',
    'invoice_items', 'project_photos', 'bank_statements', 'dismissed_pendencies',
    'supplier_documents', 'organization_settings'
  ] loop
    execute format('alter table public.%I alter column organization_id set default public.current_org_id()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 4. Unicidade passa a valer POR organização
-- ---------------------------------------------------------------------
alter table public.funding_sources  drop constraint if exists funding_sources_name_key;
alter table public.funding_sources  add constraint funding_sources_org_name_key unique (organization_id, name);

alter table public.project_statuses drop constraint if exists project_statuses_name_key;
alter table public.project_statuses add constraint project_statuses_org_name_key unique (organization_id, name);

alter table public.projects drop constraint if exists projects_code_key;
alter table public.projects add constraint projects_org_code_key unique (organization_id, code);

-- Uma linha de configuração por organização
alter table public.organization_settings add constraint organization_settings_org_key unique (organization_id);
alter table public.organization_settings alter column company_name set default 'Minha instituição';

-- Descrição curta da instituição, usada pela IA para contextualizar a análise de
-- editais e a geração de projetos (antes isso estava fixo no código como "ILPI").
alter table public.organization_settings add column about text;
update public.organization_settings
  set about = 'instituição de longa permanência para idosos (ILPI), sem fins lucrativos'
  where organization_id = '00000000-0000-4000-8000-000000000001';

-- Configuração de backup: uma linha por organização (antes era a linha única id = 1)
alter table public.backup_settings drop constraint if exists backup_settings_pkey;
alter table public.backup_settings drop constraint if exists backup_settings_id_check;
alter table public.backup_settings drop column id;
alter table public.backup_settings add primary key (organization_id);

-- Lookups ganham "ativo" (itens desativados somem dos formulários mas continuam
-- aparecendo em projetos antigos que os usam)
alter table public.funding_sources  add column active boolean not null default true;
alter table public.project_statuses add column active boolean not null default true;

-- ---------------------------------------------------------------------
-- 5. Vocabulários cadastráveis (substituem os ENUMs fixos)
-- ---------------------------------------------------------------------
create table public.vocabulary_items (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null default public.current_org_id() references public.organizations(id) on delete restrict,
  kind            text not null check (kind in ('term_type', 'budget_category', 'document_type', 'supplier_document_type')),
  key             text not null,        -- valor gravado nos registros (estável; nunca muda)
  label           text not null,        -- texto exibido (editável)
  sort_order      int not null default 0,
  active          boolean not null default true,
  created_at      timestamptz not null default now(),
  unique (organization_id, kind, key)
);

comment on table public.vocabulary_items is 'Listas de opções editáveis por organização: tipo de instrumento, categoria de item de orçamento, tipo de documento-base e tipo de documento de fornecedor. O valor gravado nos registros é `key`; `label` é só o texto exibido.';

create index idx_vocabulary_items_org_kind on public.vocabulary_items(organization_id, kind);
alter table public.vocabulary_items enable row level security;

-- Converte as colunas ENUM em texto, preservando os valores atuais (viram as `key`s).
alter table public.projects alter column term_type type text using term_type::text;

alter table public.budget_items alter column category drop default;
alter table public.budget_items alter column category type text using category::text;
alter table public.budget_items alter column category set default 'permanente';

alter table public.project_documents alter column doc_type type text using doc_type::text;
alter table public.supplier_documents alter column doc_type type text using doc_type::text;

drop type if exists term_type;
drop type if exists budget_item_category;
drop type if exists base_document_type;
drop type if exists supplier_document_type;

-- ---------------------------------------------------------------------
-- 6. Valores padrão de uma organização nova (também usado para a nº 1)
-- ---------------------------------------------------------------------
create or replace function public.seed_organization_defaults(p_org uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.funding_sources (organization_id, name) values
    (p_org, 'Emenda Parlamentar'), (p_org, 'Termo de Fomento'), (p_org, 'Termo de Colaboração'),
    (p_org, 'Empresa Privada'), (p_org, 'Fundo Público'), (p_org, 'Doação Vinculada'), (p_org, 'Outra Fonte')
  on conflict do nothing;

  insert into public.project_statuses (organization_id, name, sort_order) values
    (p_org, 'Em elaboração', 1), (p_org, 'Aguardando aprovação', 2), (p_org, 'Em execução', 3),
    (p_org, 'Prestação de contas em andamento', 4), (p_org, 'Encerrado', 5), (p_org, 'Cancelado', 6)
  on conflict do nothing;

  insert into public.vocabulary_items (organization_id, kind, key, label, sort_order) values
    (p_org, 'term_type', 'termo_fomento', 'Termo de Fomento', 1),
    (p_org, 'term_type', 'termo_colaboracao', 'Termo de Colaboração', 2),
    (p_org, 'term_type', 'convenio', 'Convênio', 3),
    (p_org, 'term_type', 'contrato', 'Contrato', 4),
    (p_org, 'term_type', 'acordo_cooperacao', 'Acordo de Cooperação', 5),
    (p_org, 'term_type', 'outro', 'Outro', 6),

    (p_org, 'budget_category', 'permanente', 'Bem permanente', 1),
    (p_org, 'budget_category', 'custeio', 'Custeio', 2),
    (p_org, 'budget_category', 'obra', 'Obra', 3),
    (p_org, 'budget_category', 'outro', 'Outro', 4),

    (p_org, 'document_type', 'edital', 'Edital', 1),
    (p_org, 'document_type', 'termo_fomento', 'Termo de Fomento', 2),
    (p_org, 'document_type', 'termo_colaboracao', 'Termo de Colaboração', 3),
    (p_org, 'document_type', 'plano_trabalho', 'Plano de Trabalho', 4),
    (p_org, 'document_type', 'termo_referencia', 'Termo de Referência', 5),
    (p_org, 'document_type', 'lei', 'Lei', 6),
    (p_org, 'document_type', 'resolucao', 'Resolução', 7),
    (p_org, 'document_type', 'manual', 'Manual', 8),
    (p_org, 'document_type', 'instrucao_normativa', 'Instrução Normativa', 9),
    (p_org, 'document_type', 'anexo', 'Anexo', 10),
    (p_org, 'document_type', 'outro', 'Outro', 11),

    (p_org, 'supplier_document_type', 'orcamento', 'Orçamento/Cotação', 1),
    (p_org, 'supplier_document_type', 'cnd_federal', 'CND Federal', 2),
    (p_org, 'supplier_document_type', 'cnd_estadual', 'CND Estadual', 3),
    (p_org, 'supplier_document_type', 'cnd_municipal', 'CND Municipal', 4),
    (p_org, 'supplier_document_type', 'cnd_fgts', 'CRF — FGTS', 5),
    (p_org, 'supplier_document_type', 'cnd_trabalhista', 'CNDT — Trabalhista', 6),
    (p_org, 'supplier_document_type', 'contrato_social', 'Contrato Social / Cartão CNPJ', 7),
    (p_org, 'supplier_document_type', 'outro', 'Outro', 8)
  on conflict do nothing;
end;
$$;

-- Só o servidor (service role) pode chamar — nunca um usuário comum.
revoke all on function public.seed_organization_defaults(uuid) from public, anon, authenticated;

-- A organização nº 1 já tem fontes e status (migrados); completa só os vocabulários novos.
select public.seed_organization_defaults('00000000-0000-4000-8000-000000000001');

-- Cria uma organização nova já pronta para uso (chamada pelo servidor / SQL Editor):
--   select public.create_organization('Nome da Instituição', 'slug-do-cliente');
-- Depois crie o primeiro administrador (veja o README).
create or replace function public.create_organization(p_name text, p_slug text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare new_id uuid;
begin
  insert into public.organizations (slug) values (lower(p_slug)) returning id into new_id;
  insert into public.organization_settings (organization_id, company_name) values (new_id, p_name);
  insert into public.backup_settings (organization_id) values (new_id);
  perform public.seed_organization_defaults(new_id);
  return new_id;
end;
$$;

revoke all on function public.create_organization(text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 7. Marca pública da organização (tela de login, antes de qualquer login)
-- ---------------------------------------------------------------------
-- Antes, organization_settings era legível por qualquer pessoa. Agora isso seria
-- vazamento entre clientes (CNPJ, telefone etc.), então a leitura pública passa
-- por esta função, que devolve SOMENTE nome e logo.
-- Resolve a organização pelo domínio personalizado ou pelo slug do subdomínio;
-- se houver apenas uma organização ativa, usa ela (instalação de cliente único).
create or replace function public.get_public_branding(p_host text, p_slug text)
returns table (organization_id uuid, company_name text, logo_path text)
language sql
security definer
stable
set search_path = public
as $$
  with matched as (
    select o.id from public.organizations o
    where o.active
      and ((p_host is not null and o.custom_domain = lower(p_host))
        or (p_slug is not null and o.slug = lower(p_slug)))
    limit 1
  ), fallback as (
    select o.id from public.organizations o
    where o.active
      and not exists (select 1 from matched)
      and (select count(*) from public.organizations where active) = 1
  )
  select s.organization_id, s.company_name, s.logo_path
  from public.organization_settings s
  where s.organization_id in (select id from matched union all select id from fallback)
  limit 1;
$$;

grant execute on function public.get_public_branding(text, text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 8. Proteções de integridade entre organizações
-- ---------------------------------------------------------------------
-- (a) Registro filho só pode apontar para um projeto da MESMA organização.
create or replace function public.enforce_same_org_as_project()
returns trigger
language plpgsql
as $$
begin
  if not exists (
    select 1 from public.projects p
    where p.id = new.project_id and p.organization_id = new.organization_id
  ) then
    raise exception 'O projeto informado não pertence à sua organização.';
  end if;
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array[
    'project_documents', 'project_requirements', 'budget_items', 'invoices',
    'project_photos', 'bank_statements', 'dismissed_pendencies', 'supplier_documents'
  ] loop
    execute format(
      'create trigger enforce_org_%s before insert or update of project_id, organization_id on public.%I
       for each row execute procedure public.enforce_same_org_as_project()', t, t);
  end loop;
end $$;

create or replace function public.enforce_same_org_as_invoice()
returns trigger
language plpgsql
as $$
begin
  if not exists (
    select 1 from public.invoices i
    where i.id = new.invoice_id and i.organization_id = new.organization_id
  ) then
    raise exception 'A nota fiscal informada não pertence à sua organização.';
  end if;
  return new;
end;
$$;

create trigger enforce_org_invoice_items
  before insert or update of invoice_id, organization_id on public.invoice_items
  for each row execute procedure public.enforce_same_org_as_invoice();

-- (b) Ninguém troca a própria organização; só admin altera papel/ativo.
-- (Antes, "profiles_update_self" deixava qualquer usuário se promover a admin.)
-- Chamadas do servidor (service role) não têm auth.uid() e passam livremente.
create or replace function public.profiles_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  if new.organization_id is distinct from old.organization_id then
    raise exception 'Não é permitido trocar a organização de um usuário.';
  end if;
  if (new.role is distinct from old.role or new.active is distinct from old.active)
     and not public.is_admin() then
    raise exception 'Apenas administradores podem alterar papel ou situação de usuários.';
  end if;
  return new;
end;
$$;

create trigger profiles_guard
  before update on public.profiles
  for each row execute procedure public.profiles_guard();

-- ---------------------------------------------------------------------
-- 9. RLS — tudo filtrado por organização
-- ---------------------------------------------------------------------
-- Tabelas de negócio: leitura para quem é da organização, escrita para admin/gestor.
do $$
declare t text;
begin
  foreach t in array array[
    'projects', 'project_documents', 'project_requirements', 'budget_items',
    'invoices', 'invoice_items', 'project_photos', 'bank_statements',
    'dismissed_pendencies', 'supplier_documents'
  ] loop
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('drop policy if exists %I on public.%I', t || '_write', t);
    execute format('create policy %I on public.%I for select using (organization_id = public.current_org_id())', t || '_select', t);
    execute format(
      'create policy %I on public.%I for all
         using (public.is_staff() and organization_id = public.current_org_id())
         with check (public.is_staff() and organization_id = public.current_org_id())', t || '_write', t);
  end loop;
end $$;

-- Lookups (fontes, status, vocabulários): todos da organização leem; só admin edita.
do $$
declare t text;
begin
  foreach t in array array['funding_sources', 'project_statuses', 'vocabulary_items'] loop
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('create policy %I on public.%I for select using (organization_id = public.current_org_id())', t || '_select', t);
    execute format(
      'create policy %I on public.%I for all
         using (public.is_admin() and organization_id = public.current_org_id())
         with check (public.is_admin() and organization_id = public.current_org_id())', t || '_write', t);
  end loop;
end $$;

-- profiles
drop policy if exists "profiles_select" on public.profiles;
drop policy if exists "profiles_update_self" on public.profiles;
drop policy if exists "profiles_insert_admin" on public.profiles;
drop policy if exists "profiles_update_admin" on public.profiles;

create policy "profiles_select" on public.profiles
  for select using (
    organization_id = public.current_org_id() and (id = auth.uid() or public.is_staff())
  );
create policy "profiles_update_self" on public.profiles
  for update using (id = auth.uid());
create policy "profiles_insert_admin" on public.profiles
  for insert with check (public.is_staff() and organization_id = public.current_org_id());
create policy "profiles_update_admin" on public.profiles
  for update using (public.is_staff() and organization_id = public.current_org_id());

-- audit_logs
drop policy if exists "audit_logs_select" on public.audit_logs;
create policy "audit_logs_select" on public.audit_logs
  for select using (public.is_staff() and organization_id = public.current_org_id());

-- organization_settings (a leitura pública saiu: agora é pela função get_public_branding)
drop policy if exists "organization_settings_select" on public.organization_settings;
drop policy if exists "organization_settings_select_public" on public.organization_settings;
drop policy if exists "organization_settings_write" on public.organization_settings;
create policy "organization_settings_select" on public.organization_settings
  for select using (organization_id = public.current_org_id());
create policy "organization_settings_write" on public.organization_settings
  for all using (public.is_staff() and organization_id = public.current_org_id())
  with check (public.is_staff() and organization_id = public.current_org_id());

-- organizations: cada usuário vê só a sua; criação/edição é feita pelo servidor.
create policy "organizations_select" on public.organizations
  for select using (id = public.current_org_id());

-- backups: só admin da organização
drop policy if exists "backups_admin_select" on public.backups;
drop policy if exists "backup_settings_admin_select" on public.backup_settings;
create policy "backups_admin_select" on public.backups
  for select using (public.is_admin() and organization_id = public.current_org_id());
create policy "backup_settings_admin_select" on public.backup_settings
  for select using (public.is_admin() and organization_id = public.current_org_id());

-- ---------------------------------------------------------------------
-- 10. Storage — arquivos isolados por organização
-- ---------------------------------------------------------------------
-- 'project-documents': todo caminho começa com o ID do projeto ({projeto}/...).
-- O acesso só é liberado se esse projeto for visível para o usuário (ou seja,
-- da organização dele — a RLS de projects vale dentro desta consulta).
drop policy if exists "project_documents_storage_select" on storage.objects;
drop policy if exists "project_documents_storage_insert" on storage.objects;
drop policy if exists "project_documents_storage_delete" on storage.objects;

create policy "project_documents_storage_select" on storage.objects
  for select using (
    bucket_id = 'project-documents'
    and exists (select 1 from public.projects p where p.id::text = (storage.foldername(name))[1])
  );
create policy "project_documents_storage_insert" on storage.objects
  for insert with check (
    bucket_id = 'project-documents'
    and public.is_staff()
    and exists (select 1 from public.projects p where p.id::text = (storage.foldername(name))[1])
  );
create policy "project_documents_storage_delete" on storage.objects
  for delete using (
    bucket_id = 'project-documents'
    and public.is_staff()
    and exists (select 1 from public.projects p where p.id::text = (storage.foldername(name))[1])
  );

-- 'organization-assets' (logo, público para leitura): novos uploads vão para {organização}/...
-- (o logo antigo, na raiz do bucket, continua sendo lido normalmente).
drop policy if exists "organization_assets_write" on storage.objects;
drop policy if exists "organization_assets_update" on storage.objects;
drop policy if exists "organization_assets_delete" on storage.objects;

create policy "organization_assets_write" on storage.objects
  for insert with check (
    bucket_id = 'organization-assets' and public.is_staff()
    and (storage.foldername(name))[1] = public.current_org_id()::text
  );
create policy "organization_assets_update" on storage.objects
  for update using (
    bucket_id = 'organization-assets' and public.is_staff()
    and (storage.foldername(name))[1] = public.current_org_id()::text
  );
create policy "organization_assets_delete" on storage.objects
  for delete using (
    bucket_id = 'organization-assets' and public.is_staff()
    and (storage.foldername(name))[1] = public.current_org_id()::text
  );
