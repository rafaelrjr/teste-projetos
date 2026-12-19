-- Cadastro de novas instituições: CNPJ único, aceite dos termos e limite de tentativas.

-- Um CNPJ = uma instituição (comparando só os dígitos).
create unique index if not exists organization_settings_cnpj_digits_key
  on public.organization_settings ((regexp_replace(cnpj, '\D', '', 'g')))
  where cnpj is not null and regexp_replace(cnpj, '\D', '', 'g') <> '';

-- Registro do aceite dos Termos de Uso e da Política de Privacidade (LGPD).
create table if not exists public.terms_acceptances (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid references auth.users(id) on delete set null,
  organization_id  uuid references public.organizations(id) on delete cascade,
  document         text not null check (document in ('termos', 'privacidade')),
  version          text not null,
  accepted_at      timestamptz not null default now()
);
alter table public.terms_acceptances enable row level security;
-- Sem políticas: somente o servidor (chave de serviço) grava e lê.

-- Limite de tentativas de cadastro por origem (guarda só um hash do IP).
create table if not exists public.signup_attempts (
  id          bigint generated always as identity primary key,
  ip_hash     text not null,
  created_at  timestamptz not null default now()
);
create index if not exists signup_attempts_ip_idx on public.signup_attempts (ip_hash, created_at desc);
alter table public.signup_attempts enable row level security;

-- O cadastro público chama create_organization pelo servidor (chave de serviço).
grant execute on function public.create_organization(text, text) to service_role;
