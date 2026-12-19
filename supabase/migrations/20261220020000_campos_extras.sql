-- Campos extras opcionais nos projetos (definidos por cada instituição em Configurações).
alter table public.vocabulary_items drop constraint if exists vocabulary_items_kind_check;
alter table public.vocabulary_items add constraint vocabulary_items_kind_check
  check (kind in ('term_type', 'budget_category', 'document_type', 'supplier_document_type', 'project_field'));

alter table public.projects add column if not exists custom_values jsonb not null default '{}'::jsonb;
alter table public.projects drop constraint if exists projects_custom_values_object;
alter table public.projects add constraint projects_custom_values_object check (jsonb_typeof(custom_values) = 'object');
