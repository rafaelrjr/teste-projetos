-- Cupons de desconto na assinatura. Pode rodar mais de uma vez.
create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9-]{3,30}$'),
  percent integer not null check (percent between 1 and 90),
  months integer not null default 1 check (months between 1 and 24),
  valid_until date,
  max_uses integer check (max_uses > 0),
  active boolean not null default true,
  note text,
  created_at timestamptz not null default now()
);

create table if not exists public.coupon_redemptions (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references public.coupons(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  unique (coupon_id, organization_id)
);

-- Sem políticas: só o servidor (painel do dono e cobrança) lê e grava.
alter table public.coupons enable row level security;
alter table public.coupon_redemptions enable row level security;
revoke all on public.coupons, public.coupon_redemptions from anon, authenticated;
grant all on public.coupons, public.coupon_redemptions to service_role;

-- Desconto em andamento na assinatura.
alter table public.subscriptions add column if not exists discount_code text;
alter table public.subscriptions add column if not exists discount_percent integer;
alter table public.subscriptions add column if not exists discount_left integer not null default 0;
alter table public.subscriptions add column if not exists full_price_cents integer;
