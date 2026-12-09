-- =====================================================================
-- Permissões de acesso às tabelas (GRANTs) para a API do Supabase
-- =====================================================================
-- Projetos Supabase novos NÃO liberam automaticamente as tabelas criadas pelo SQL
-- Editor para os papéis da API (authenticated / service_role). Sem isso, qualquer
-- consulta falha com "permission denied for table ..." mesmo com a RLS correta.
-- Os GRANTs só dão o direito de TENTAR acessar; quais linhas cada pessoa enxerga
-- continua sendo decidido pelas políticas RLS (por organização).
-- É seguro rodar de novo (GRANT é idempotente).
-- =====================================================================
grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

grant execute on function public.current_org_id() to authenticated, service_role;
grant execute on function public.is_staff() to authenticated, service_role;
grant execute on function public.is_admin() to authenticated, service_role;
grant execute on function public.get_public_branding(text, text) to anon, authenticated, service_role;

alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;
