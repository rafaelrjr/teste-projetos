-- Cobrança anual e valor contratado por assinante. Pode ser executada mais de uma vez.

-- Preço por ano de cada plano (0 = não oferece anual). Começa em 10 mensalidades (2 meses grátis).
alter table public.plans add column if not exists price_yearly_cents integer check (price_yearly_cents >= 0);
update public.plans set price_yearly_cents = price_cents * 10
  where price_yearly_cents is null and is_public and price_cents > 0;

-- Valor que cada instituição contratou (por mês ou por ano, conforme billing_cycle).
alter table public.subscriptions add column if not exists price_cents integer;
alter table public.subscriptions add column if not exists pending_price_cents integer;
alter table public.subscriptions add column if not exists pending_cycle text
  check (pending_cycle in ('monthly', 'yearly'));

-- Quem já assina: assume o preço atual do plano.
update public.subscriptions s set price_cents = p.price_cents
  from public.plans p
  where p.key = s.plan_key and s.price_cents is null
    and s.asaas_subscription_id is not null and s.status in ('active', 'past_due');
