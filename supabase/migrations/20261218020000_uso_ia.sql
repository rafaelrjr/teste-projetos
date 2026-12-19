-- Registro de uso da IA por instituição (para limitar o consumo diário).
create table if not exists public.ai_usage (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null default public.current_org_id() references public.organizations(id) on delete cascade,
  user_id         uuid references auth.users(id) on delete set null,
  kind            text not null,
  created_at      timestamptz not null default now()
);
create index if not exists ai_usage_org_day on public.ai_usage (organization_id, created_at desc);

alter table public.ai_usage enable row level security;
drop policy if exists "ai_usage_select" on public.ai_usage;
drop policy if exists "ai_usage_insert" on public.ai_usage;
create policy "ai_usage_select" on public.ai_usage
  for select using (public.is_staff() and organization_id = public.current_org_id());
create policy "ai_usage_insert" on public.ai_usage
  for insert with check (public.is_staff() and organization_id = public.current_org_id());

grant select, insert on public.ai_usage to authenticated;
