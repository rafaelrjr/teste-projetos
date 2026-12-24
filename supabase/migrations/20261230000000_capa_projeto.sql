-- Quais informações aparecem na capa do projeto impresso (lista de chaves). Nulo = padrão.
alter table public.projects add column if not exists cover_fields jsonb;
