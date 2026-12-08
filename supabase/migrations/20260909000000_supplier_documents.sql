-- =====================================================================
-- Documentação de fornecedores: orçamentos/cotações, CNDs e outros
-- documentos de regularidade/idoneidade das empresas contratadas,
-- vinculados ao projeto e, quando fizer sentido (caso de orçamento),
-- a um item específico do orçamento do projeto.
-- =====================================================================
-- Reaproveita o bucket 'project-documents' já existente (Fase 1), numa
-- subpasta própria por projeto — não é necessário criar bucket novo nem
-- novas políticas de Storage (mesmo padrão já usado em fotos e NFs).

create type supplier_document_type as enum (
  'orcamento',        -- orçamento/cotação de preço de um item
  'cnd_federal',       -- CND Federal (Receita Federal/PGFN)
  'cnd_estadual',      -- CND Estadual
  'cnd_municipal',     -- CND Municipal
  'cnd_fgts',          -- CRF (regularidade do FGTS)
  'cnd_trabalhista',   -- CNDT (Justiça do Trabalho)
  'contrato_social',   -- contrato social / cartão CNPJ do fornecedor
  'outro'
);

create table public.supplier_documents (
  id                 uuid primary key default uuid_generate_v4(),
  project_id         uuid not null references public.projects(id) on delete cascade,
  budget_item_id     uuid references public.budget_items(id) on delete set null,
  supplier_name      text not null,
  supplier_document  text,             -- CNPJ ou CPF do fornecedor (opcional)
  doc_type           supplier_document_type not null,
  file_name          text not null,
  file_path          text not null,    -- caminho no Supabase Storage
  notes              text,
  uploaded_by        uuid references public.profiles(id),
  uploaded_at        timestamptz not null default now()
);

comment on table public.supplier_documents is 'Documentação de regularidade/idoneidade dos fornecedores contratados: orçamentos/cotações (opcionalmente vinculados a um item do orçamento do projeto), CNDs e outros documentos.';

create index idx_supplier_documents_project on public.supplier_documents(project_id);
create index idx_supplier_documents_budget_item on public.supplier_documents(budget_item_id);

alter table public.supplier_documents enable row level security;

-- Mesma regra do resto do sistema: leitura para qualquer autenticado,
-- escrita restrita a admin/gestor (função is_staff() já existe desde a
-- Fase 1).
create policy "supplier_documents_select" on public.supplier_documents
  for select using (auth.role() = 'authenticated');
create policy "supplier_documents_write" on public.supplier_documents
  for all using (public.is_staff()) with check (public.is_staff());
