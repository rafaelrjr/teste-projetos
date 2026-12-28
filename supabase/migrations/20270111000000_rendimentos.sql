-- Rendimentos da conta de aplicação e devoluções ao financiador. Pode rodar mais de uma vez.
create table if not exists public.project_yields (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null default public.current_org_id() references public.organizations(id) on delete restrict,
  project_id uuid not null references public.projects(id) on delete cascade,
  kind text not null check (kind in ('rendimento', 'devolucao')),
  origin text not null default 'rendimento' check (origin in ('rendimento', 'saldo')),
  movement_date date not null,
  amount numeric(14,2) not null check (amount > 0),
  description text,
  file_path text,
  uploaded_at timestamptz not null default now()
);
create index if not exists project_yields_project_idx on public.project_yields (project_id);

alter table public.project_yields enable row level security;
grant select, insert, update, delete on public.project_yields to authenticated;
grant all on public.project_yields to service_role;

drop policy if exists project_yields_select on public.project_yields;
create policy project_yields_select on public.project_yields for select using (organization_id = public.current_org_id());
drop policy if exists project_yields_write on public.project_yields;
create policy project_yields_write on public.project_yields for all
  using (public.is_staff() and organization_id = public.current_org_id())
  with check (public.is_staff() and organization_id = public.current_org_id());

-- Modo consulta (assinatura vencida): nada é gravado.
drop policy if exists billing_guard_insert on public.project_yields;
drop policy if exists billing_guard_update on public.project_yields;
drop policy if exists billing_guard_delete on public.project_yields;
create policy billing_guard_insert on public.project_yields as restrictive for insert to authenticated with check (public.org_can_write(organization_id));
create policy billing_guard_update on public.project_yields as restrictive for update to authenticated using (public.org_can_write(organization_id)) with check (public.org_can_write(organization_id));
create policy billing_guard_delete on public.project_yields as restrictive for delete to authenticated using (public.org_can_write(organization_id));

drop trigger if exists enforce_org_project_yields on public.project_yields;
create trigger enforce_org_project_yields before insert or update of project_id, organization_id on public.project_yields
  for each row execute procedure public.enforce_same_org_as_project();

drop trigger if exists audit_project_yields on public.project_yields;
create trigger audit_project_yields after insert or update or delete on public.project_yields
  for each row execute procedure public.audit_row_change();
