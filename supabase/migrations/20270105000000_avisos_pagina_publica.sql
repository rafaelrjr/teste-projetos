-- Avisos de prazos por e-mail e página pública configurável. Pode ser executada mais de uma vez.
alter table public.organization_settings add column if not exists email_alerts boolean not null default true;
alter table public.projects add column if not exists public_message text;
alter table public.projects add column if not exists public_sections jsonb; -- nulo = mostra tudo
