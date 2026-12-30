-- Campos que o SIGEF pede no cadastro da proposta. Pode rodar mais de uma vez.
alter table public.projects add column if not exists counterpart_financial numeric(14,2) check (counterpart_financial >= 0);
alter table public.projects add column if not exists counterpart_goods numeric(14,2) check (counterpart_goods >= 0);
alter table public.budget_items add column if not exists expense_type text;
alter table public.budget_items add column if not exists resource_source text;
alter table public.budget_items add column if not exists budget_code text;
alter table public.project_goals add column if not exists steps text;
