-- Planos, assinaturas e limites (Fase 3).
-- Cada instituição tem UMA assinatura. Planos diferem por funcionalidades e
-- por limites de apoio; os valores ficam na tabela `plans` (editável).

create table if not exists public.plans (
  key          text primary key,
  name         text not null,
  description  text,
  price_cents  integer not null default 0 check (price_cents >= 0),
  features     jsonb not null default '{}'::jsonb,
  limits       jsonb not null default '{}'::jsonb,
  sort_order   integer not null default 0,
  active       boolean not null default true,
  is_public    boolean not null default true
);

create table if not exists public.subscriptions (
  organization_id        uuid primary key references public.organizations(id) on delete cascade,
  plan_key               text not null references public.plans(key),
  status                 text not null default 'trialing'
                         check (status in ('trialing', 'active', 'past_due', 'canceled', 'courtesy')),
  billing_cycle          text not null default 'monthly' check (billing_cycle in ('monthly', 'yearly')),
  trial_ends_at          timestamptz,
  current_period_end     timestamptz,
  grace_until            timestamptz,
  asaas_customer_id      text,
  asaas_subscription_id  text,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

alter table public.plans enable row level security;
alter table public.subscriptions enable row level security;

drop policy if exists "plans_select" on public.plans;
create policy "plans_select" on public.plans for select to authenticated using (active);

drop policy if exists "subscriptions_select" on public.subscriptions;
create policy "subscriptions_select" on public.subscriptions for select to authenticated
  using (organization_id = public.current_org_id());
-- Escrita: somente o servidor (chave de serviço / webhooks) — nenhuma política de escrita.

grant select on public.plans, public.subscriptions to authenticated;

-- Planos iniciais ---------------------------------------------------------
insert into public.plans (key, name, description, price_cents, features, limits, sort_order, is_public) values
 ('essencial', 'Essencial', 'Organize projetos, notas fiscais e relatórios.', 6900,
  '{"templates":false,"ai":false,"public_verification":false,"labels":false,"backup_auto":false,"audit":false,"brand_color":false,"custom_fields":false,"subdomain":false,"custom_domain":false}',
  '{"users":3,"active_projects":10,"storage_mb":5120,"ai_per_day":0}', 1, true),
 ('profissional', 'Profissional', 'Modelos de prestação de contas, IA, QR e backup semanal.', 14900,
  '{"templates":true,"ai":true,"public_verification":true,"labels":true,"backup_auto":true,"audit":true,"brand_color":true,"custom_fields":true,"subdomain":true,"custom_domain":false}',
  '{"users":8,"active_projects":40,"storage_mb":30720,"ai_per_day":20,"backup_min_days":7}', 2, true),
 ('completo', 'Completo', 'Tudo do Profissional, domínio próprio, backup diário e suporte prioritário.', 29900,
  '{"templates":true,"ai":true,"public_verification":true,"labels":true,"backup_auto":true,"audit":true,"brand_color":true,"custom_fields":true,"subdomain":true,"custom_domain":true}',
  '{"users":20,"storage_mb":102400,"ai_per_day":100,"backup_min_days":1}', 3, true),
 ('cortesia', 'Cortesia', 'Todos os recursos, sem limites (concedido pelo dono do sistema).', 0,
  '{"templates":true,"ai":true,"public_verification":true,"labels":true,"backup_auto":true,"audit":true,"brand_color":true,"custom_fields":true,"subdomain":true,"custom_domain":true}',
  '{"ai_per_day":100,"backup_min_days":1}', 99, false)
on conflict (key) do nothing;

-- Quem já existe (ex.: Asilo Dom Bosco) fica em cortesia, sem interrupção.
insert into public.subscriptions (organization_id, plan_key, status)
select o.id, 'cortesia', 'courtesy' from public.organizations o
on conflict (organization_id) do nothing;

-- Pode gravar? (sem assinatura registrada = pode, para não travar instalações antigas)
create or replace function public.org_can_write(p_org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select case s.status
      when 'courtesy' then true
      when 'active'   then true
      when 'trialing' then coalesce(s.trial_ends_at, now()) >= now()
      when 'past_due' then coalesce(s.grace_until, now()) >= now()
      when 'canceled' then coalesce(s.current_period_end, now()) >= now()
      else false end
    from public.subscriptions s where s.organization_id = p_org
  ), true);
$$;

-- Plano, funcionalidades e limites da organização de quem está logado.
create or replace function public.org_entitlements()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'plan_key', p.key, 'plan_name', p.name, 'status', s.status,
    'features', p.features, 'limits', p.limits,
    'can_write', public.org_can_write(s.organization_id),
    'trial_ends_at', s.trial_ends_at, 'grace_until', s.grace_until,
    'current_period_end', s.current_period_end, 'billing_cycle', s.billing_cycle)
  from public.subscriptions s join public.plans p on p.key = s.plan_key
  where s.organization_id = public.current_org_id();
$$;

-- Uso atual (para mostrar na tela e conferir limites).
create or replace function public.org_usage()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  org uuid := public.current_org_id();
  v_users int; v_projects int; v_storage bigint;
begin
  if org is null then return null; end if;
  select count(*) into v_users from public.profiles where organization_id = org and active;
  select count(*) into v_projects from public.projects p
    left join public.project_statuses st on st.id = p.status_id
    where p.organization_id = org and coalesce(st.is_closed, false) = false;
  begin
    select coalesce(sum((o.metadata->>'size')::bigint), 0) into v_storage
    from storage.objects o join public.projects p on o.name like p.id::text || '/%'
    where p.organization_id = org and o.bucket_id = 'project-documents';
  exception when others then v_storage := null;
  end;
  return jsonb_build_object('users', v_users, 'active_projects', v_projects, 'storage_bytes', v_storage);
end $$;

grant execute on function public.org_entitlements() to authenticated;
grant execute on function public.org_usage() to authenticated;
grant execute on function public.org_can_write(uuid) to authenticated;

-- Somente leitura quando a assinatura vence: nenhuma escrita nas tabelas de negócio.
do $$
declare t text;
begin
  foreach t in array array[
    'funding_sources', 'project_statuses', 'vocabulary_items', 'projects', 'project_documents',
    'project_requirements', 'budget_items', 'invoices', 'invoice_items', 'project_photos',
    'bank_statements', 'dismissed_pendencies', 'supplier_documents'
  ] loop
    execute format('drop policy if exists billing_guard_insert on public.%I', t);
    execute format('drop policy if exists billing_guard_update on public.%I', t);
    execute format('drop policy if exists billing_guard_delete on public.%I', t);
    execute format('create policy billing_guard_insert on public.%I as restrictive for insert to authenticated with check (public.org_can_write(organization_id))', t);
    execute format('create policy billing_guard_update on public.%I as restrictive for update to authenticated using (public.org_can_write(organization_id)) with check (public.org_can_write(organization_id))', t);
    execute format('create policy billing_guard_delete on public.%I as restrictive for delete to authenticated using (public.org_can_write(organization_id))', t);
  end loop;
end $$;

-- Organizações novas nascem com teste grátis de 14 dias no plano Profissional.
create or replace function public.create_organization(p_name text, p_slug text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare new_id uuid;
begin
  insert into public.organizations (slug) values (lower(p_slug)) returning id into new_id;
  insert into public.organization_settings (organization_id, company_name) values (new_id, p_name);
  insert into public.backup_settings (organization_id) values (new_id);
  insert into public.subscriptions (organization_id, plan_key, status, trial_ends_at)
    values (new_id, 'profissional', 'trialing', now() + interval '14 days');
  perform public.seed_organization_defaults(new_id);
  return new_id;
end;
$$;
revoke all on function public.create_organization(text, text) from public, anon, authenticated;
