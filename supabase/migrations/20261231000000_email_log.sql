-- Registro dos e-mails automáticos enviados (evita mandar o mesmo aviso duas vezes).
create table if not exists public.email_log (
  id              bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  kind            text not null,   -- ex.: 'trial_ending', 'trial_ended'
  ref             text not null,   -- referência do aviso (ex.: data de fim do teste)
  sent_at         timestamptz not null default now(),
  unique (organization_id, kind, ref)
);
-- Só o servidor (chave de serviço) lê e grava aqui: RLS ligado e nenhuma política.
alter table public.email_log enable row level security;
