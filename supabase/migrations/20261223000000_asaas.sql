-- Integração de pagamentos (Asaas): estado da cobrança e eventos já processados.
alter table public.subscriptions add column if not exists pending_plan_key text references public.plans(key);
alter table public.subscriptions add column if not exists asaas_last_invoice_url text;

-- Cada aviso (webhook) do Asaas é processado uma única vez.
create table if not exists public.billing_events (
  event_id         text primary key,
  event            text not null,
  organization_id  uuid references public.organizations(id) on delete set null,
  received_at      timestamptz not null default now()
);
alter table public.billing_events enable row level security;
-- Sem políticas: somente o servidor (chave de serviço).

-- Rede de segurança: assinatura "ativa" sem renovação há mais de 10 dias vira somente leitura
-- (caso um aviso de pagamento se perca). Ativa sem data de validade (ajuste manual) segue liberada.
create or replace function public.org_can_write(p_org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select case s.status
      when 'courtesy' then true
      when 'active'   then s.current_period_end is null or s.current_period_end + interval '10 days' >= now()
      when 'trialing' then coalesce(s.trial_ends_at, now()) >= now()
      when 'past_due' then coalesce(s.grace_until, now()) >= now()
      when 'canceled' then coalesce(s.current_period_end, now()) >= now()
      else false end
    from public.subscriptions s where s.organization_id = p_org
  ), true);
$$;
