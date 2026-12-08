-- =====================================================================
-- Sistema Projetos Asilo Dom Bosco — Schema Fase 1 (Núcleo)
-- =====================================================================
-- Escopo desta fase: autenticação/permissões, cadastro de projetos,
-- documentos-base, regras/requisitos do projeto (cadastro manual, a
-- extração automática via IA vem na Fase 4), itens + orçamento
-- previsto x atual, e estrutura básica de auditoria.
--
-- Fora do escopo desta fase (entram na Fase 2): notas fiscais,
-- pagamentos, extratos bancários, fotos de comprovação, checklist
-- documental automático, centro de pendências.
--
-- Convenções:
--   - UUID como PK em todas as tabelas (padrão Supabase)
--   - created_at / updated_at em todas as tabelas de negócio
--   - updated_at mantido via trigger (moddatetime)
--   - RLS habilitado em tudo; política inicial simples por papel
--     (admin / gestor / colaborador), refinável depois
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. Extensões necessárias
-- ---------------------------------------------------------------------
create extension if not exists "uuid-ossp";
create extension if not exists moddatetime schema extensions;

-- ---------------------------------------------------------------------
-- 1. Perfis de usuário (estende auth.users do Supabase)
-- ---------------------------------------------------------------------
create type user_role as enum ('admin', 'gestor', 'colaborador');

create table public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  full_name     text not null,
  role          user_role not null default 'colaborador',
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

comment on table public.profiles is 'Perfil e papel de cada usuário do sistema, vinculado ao auth.users do Supabase.';

create trigger set_updated_at_profiles
  before update on public.profiles
  for each row execute procedure extensions.moddatetime(updated_at);

-- ---------------------------------------------------------------------
-- 2. Tabelas de apoio (lookups) — mantidas como tabelas, não enums,
--    porque a lista real de fontes de recurso/tipos varia e cresce
--    conforme a instituição capta novos tipos de parceria.
-- ---------------------------------------------------------------------
create table public.funding_sources (
  id    uuid primary key default uuid_generate_v4(),
  name  text not null unique  -- ex: 'Emenda Parlamentar', 'Termo de Fomento', 'Empresa Privada'
);

create table public.project_statuses (
  id      uuid primary key default uuid_generate_v4(),
  name    text not null unique,   -- ex: 'Em elaboração', 'Aguardando aprovação', 'Em execução', 'Encerrado'
  sort_order int not null default 0
);

-- ---------------------------------------------------------------------
-- 3. Projetos — a "ficha mestre"
-- ---------------------------------------------------------------------
create table public.projects (
  id                     uuid primary key default uuid_generate_v4(),
  code                   text not null unique,           -- código interno, ex: '2026-014'
  title                  text not null,
  object                 text,                            -- objeto do projeto
  funding_source_id      uuid references public.funding_sources(id),
  status_id              uuid references public.project_statuses(id),
  granting_partner       text,                            -- concedente/parceiro/empresa/órgão
  parliamentarian_name   text,                             -- se for emenda parlamentar
  edital_number          text,
  term_number             text,                            -- número do termo de fomento/colaboração
  process_number         text,
  tr_number               text,                            -- termo de referência
  signature_date          date,
  start_date              date,                            -- início da vigência
  end_date                date,                             -- fim da vigência
  approved_value          numeric(14,2) not null default 0,
  counterpart_value       numeric(14,2) not null default 0, -- contrapartida
  responsible_id          uuid references public.profiles(id),
  year                    int not null,
  notes                   text,
  created_by              uuid references public.profiles(id),
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

comment on table public.projects is 'Ficha mestre de cada projeto (emenda, termo de fomento, parceria privada etc.)';

create index idx_projects_year on public.projects(year);
create index idx_projects_status on public.projects(status_id);
create index idx_projects_funding_source on public.projects(funding_source_id);

create trigger set_updated_at_projects
  before update on public.projects
  for each row execute procedure extensions.moddatetime(updated_at);

-- ---------------------------------------------------------------------
-- 4. Documentos-base do projeto (edital, termo, TR, leis, anexos...)
-- ---------------------------------------------------------------------
create type base_document_type as enum (
  'edital', 'termo_fomento', 'termo_colaboracao', 'plano_trabalho',
  'termo_referencia', 'lei', 'resolucao', 'manual', 'instrucao_normativa',
  'anexo', 'outro'
);

create table public.project_documents (
  id            uuid primary key default uuid_generate_v4(),
  project_id    uuid not null references public.projects(id) on delete cascade,
  doc_type      base_document_type not null,
  file_name     text not null,
  file_path     text not null,     -- caminho no Supabase Storage
  notes         text,
  uploaded_by   uuid references public.profiles(id),
  uploaded_at   timestamptz not null default now()
);

comment on table public.project_documents is 'Documentos-base anexados ao projeto (edital, termos, leis, anexos). Notas fiscais e comprovantes entram na Fase 2 em tabela própria.';

create index idx_project_documents_project on public.project_documents(project_id);

-- ---------------------------------------------------------------------
-- 5. Regras/requisitos extraídos dos documentos-base
--    (cadastro manual nesta fase; extração automática por IA na Fase 4
--    só precisa passar a preencher esta mesma tabela)
-- ---------------------------------------------------------------------
create type requirement_category as enum (
  'permitido', 'proibido', 'obrigatorio', 'prazo', 'informativo'
);

create type requirement_status as enum (
  'atendido', 'pendente', 'nao_aplicavel'
);

create table public.project_requirements (
  id                uuid primary key default uuid_generate_v4(),
  project_id        uuid not null references public.projects(id) on delete cascade,
  source_document_id uuid references public.project_documents(id),
  source_reference  text,      -- ex: 'Edital nº 04/2026, item 6.2' — citação da origem
  description       text not null,   -- ex: 'Aquisição de bens permanentes permitida'
  category          requirement_category not null default 'informativo',
  status            requirement_status not null default 'pendente',
  created_manually  boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

comment on table public.project_requirements is 'Regras estruturadas extraídas dos documentos-base (o que o edital/termo permite, exige ou proíbe). Base para o futuro módulo de conformidade via IA.';

create index idx_project_requirements_project on public.project_requirements(project_id);

create trigger set_updated_at_requirements
  before update on public.project_requirements
  for each row execute procedure extensions.moddatetime(updated_at);

-- ---------------------------------------------------------------------
-- 6. Itens e orçamento (previsto x atual x executado)
-- ---------------------------------------------------------------------
create type budget_item_category as enum ('permanente', 'custeio', 'obra', 'outro');

create table public.budget_items (
  id                    uuid primary key default uuid_generate_v4(),
  project_id            uuid not null references public.projects(id) on delete cascade,
  item_name             text not null,
  category              budget_item_category not null default 'permanente',
  unit                  text,                      -- unidade de medida (un, kg, m² etc.)
  quantity_planned      numeric(12,2) not null default 0,
  unit_value_planned    numeric(14,2) not null default 0,
  quantity_current      numeric(12,2),              -- valor/qtd atualizado (reprogramação)
  unit_value_current     numeric(14,2),
  quantity_executed      numeric(12,2) not null default 0,
  total_value_executed   numeric(14,2) not null default 0,
  notes                  text,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

comment on table public.budget_items is 'Itens do orçamento do projeto: previsto x atual x executado. Vínculo com NF/pagamento entra na Fase 2.';

create index idx_budget_items_project on public.budget_items(project_id);

create trigger set_updated_at_budget_items
  before update on public.budget_items
  for each row execute procedure extensions.moddatetime(updated_at);

-- ---------------------------------------------------------------------
-- 7. Auditoria — registro de alterações relevantes
-- ---------------------------------------------------------------------
create table public.audit_logs (
  id            uuid primary key default uuid_generate_v4(),
  table_name    text not null,
  record_id     uuid not null,
  action        text not null,          -- 'insert' | 'update' | 'delete'
  changed_by    uuid references public.profiles(id),
  old_data      jsonb,
  new_data      jsonb,
  created_at    timestamptz not null default now()
);

comment on table public.audit_logs is 'Log de alterações em registros críticos (projetos, orçamento, requisitos). Populado via trigger genérica ou nas Server Actions.';

create index idx_audit_logs_record on public.audit_logs(table_name, record_id);

-- =====================================================================
-- 8. RLS (Row Level Security) — política inicial simples
-- =====================================================================
-- Regra geral da Fase 1: qualquer usuário autenticado com perfil ativo
-- pode LER tudo (é um sistema interno pequeno). Escrita é restrita a
-- admin e gestor. Ajustar/refinar por projeto/responsável mais adiante
-- se necessário.

alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.project_documents enable row level security;
alter table public.project_requirements enable row level security;
alter table public.budget_items enable row level security;
alter table public.audit_logs enable row level security;
alter table public.funding_sources enable row level security;
alter table public.project_statuses enable row level security;

-- helper: função para checar se o usuário logado é admin/gestor
create or replace function public.is_staff()
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and role in ('admin', 'gestor')
      and active = true
  );
$$;

-- profiles: usuário vê o próprio perfil; staff vê todos
create policy "profiles_select" on public.profiles
  for select using (id = auth.uid() or public.is_staff());
create policy "profiles_update_self" on public.profiles
  for update using (id = auth.uid());

-- leitura geral para autenticados ativos (lookups e projetos)
create policy "funding_sources_select" on public.funding_sources
  for select using (auth.role() = 'authenticated');
create policy "project_statuses_select" on public.project_statuses
  for select using (auth.role() = 'authenticated');

create policy "projects_select" on public.projects
  for select using (auth.role() = 'authenticated');
create policy "projects_write" on public.projects
  for all using (public.is_staff()) with check (public.is_staff());

create policy "project_documents_select" on public.project_documents
  for select using (auth.role() = 'authenticated');
create policy "project_documents_write" on public.project_documents
  for all using (public.is_staff()) with check (public.is_staff());

create policy "project_requirements_select" on public.project_requirements
  for select using (auth.role() = 'authenticated');
create policy "project_requirements_write" on public.project_requirements
  for all using (public.is_staff()) with check (public.is_staff());

create policy "budget_items_select" on public.budget_items
  for select using (auth.role() = 'authenticated');
create policy "budget_items_write" on public.budget_items
  for all using (public.is_staff()) with check (public.is_staff());

create policy "audit_logs_select" on public.audit_logs
  for select using (public.is_staff());

-- =====================================================================
-- 9. Seeds iniciais (lookups mais comuns — ajustar/expandir livremente)
-- =====================================================================
insert into public.funding_sources (name) values
  ('Emenda Parlamentar'),
  ('Termo de Fomento'),
  ('Termo de Colaboração'),
  ('Empresa Privada'),
  ('Fundo Público'),
  ('Doação Vinculada'),
  ('Outra Fonte');

insert into public.project_statuses (name, sort_order) values
  ('Em elaboração', 1),
  ('Aguardando aprovação', 2),
  ('Em execução', 3),
  ('Prestação de contas em andamento', 4),
  ('Encerrado', 5),
  ('Cancelado', 6);
