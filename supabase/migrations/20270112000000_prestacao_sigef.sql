-- Prestação de contas SIGEF (parcial e final) e bens permanentes. Pode rodar mais de uma vez.
create table if not exists public.project_filings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null default public.current_org_id() references public.organizations(id) on delete restrict,
  project_id uuid not null references public.projects(id) on delete cascade,
  stage text not null check (stage in ('parcial', 'final')),
  period_start date,
  period_end date,
  object_report text,
  unique (project_id, stage)
);

create table if not exists public.project_filing_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null default public.current_org_id() references public.organizations(id) on delete restrict,
  project_id uuid not null references public.projects(id) on delete cascade,
  stage text not null check (stage in ('parcial', 'final')),
  item_no integer not null check (item_no between 1 and 99),
  answer text check (answer in ('na', 'sim', 'nao')),
  unique (project_id, stage, item_no)
);

create table if not exists public.project_filing_files (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null default public.current_org_id() references public.organizations(id) on delete restrict,
  project_id uuid not null references public.projects(id) on delete cascade,
  stage text not null check (stage in ('parcial', 'final')),
  item_no integer not null check (item_no between 1 and 99),
  file_path text not null,
  file_name text not null,
  uploaded_at timestamptz not null default now()
);

create table if not exists public.project_assets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null default public.current_org_id() references public.organizations(id) on delete restrict,
  project_id uuid not null references public.projects(id) on delete cascade,
  budget_item_id uuid,
  name text not null,
  quantity numeric(14,3) not null default 1 check (quantity > 0),
  unit text,
  destination text,
  proof text,
  place_name text,
  cep text,
  address text,
  address_number text,
  complement text,
  district text,
  city text,
  uf text,
  created_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['project_filings', 'project_filing_items', 'project_filing_files', 'project_assets'] loop
    execute format('create index if not exists %I on public.%I (project_id)', t || '_project_idx', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('create policy %I on public.%I for select using (organization_id = public.current_org_id())', t || '_select', t);
    execute format('drop policy if exists %I on public.%I', t || '_write', t);
    execute format('create policy %I on public.%I for all using (public.is_staff() and organization_id = public.current_org_id()) with check (public.is_staff() and organization_id = public.current_org_id())', t || '_write', t);
    execute format('drop policy if exists billing_guard_insert on public.%I', t);
    execute format('drop policy if exists billing_guard_update on public.%I', t);
    execute format('drop policy if exists billing_guard_delete on public.%I', t);
    execute format('create policy billing_guard_insert on public.%I as restrictive for insert to authenticated with check (public.org_can_write(organization_id))', t);
    execute format('create policy billing_guard_update on public.%I as restrictive for update to authenticated using (public.org_can_write(organization_id)) with check (public.org_can_write(organization_id))', t);
    execute format('create policy billing_guard_delete on public.%I as restrictive for delete to authenticated using (public.org_can_write(organization_id))', t);
    execute format('drop trigger if exists %I on public.%I', 'enforce_org_' || t, t);
    execute format('create trigger %I before insert or update of project_id, organization_id on public.%I for each row execute procedure public.enforce_same_org_as_project()', 'enforce_org_' || t, t);
  end loop;
end $$;
