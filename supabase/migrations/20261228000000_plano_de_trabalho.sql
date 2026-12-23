-- Plano de trabalho completo: campos de texto no projeto, metas e cronograma de desembolso.
-- Reúne o que GovGestão, SIGEF/SC e Transferegov pedem no cadastro do projeto.

alter table public.projects add column if not exists justification text;
alter table public.projects add column if not exists general_objective text;
alter table public.projects add column if not exists specific_objectives text;
alter table public.projects add column if not exists target_audience text;
alter table public.projects add column if not exists beneficiaries_planned int;
alter table public.projects add column if not exists execution_location text;
alter table public.projects add column if not exists expected_results text;
alter table public.projects add column if not exists monitoring_methods text;
alter table public.projects add column if not exists technical_capacity text;
alter table public.projects add column if not exists counterpart_description text;
alter table public.projects add column if not exists other_information text;

-- Modelo de prestação de contas para emendas federais (Transferegov)
alter table public.funding_sources drop constraint if exists funding_sources_report_template_check;
alter table public.funding_sources add constraint funding_sources_report_template_check
  check (report_template is null or report_template in ('municipal','estadual','federal','empresa','doacao','generico'));

-- Metas (com indicador, quantidade, prazo e meio de verificação)
create table if not exists public.project_goals (
  id                 uuid primary key default gen_random_uuid(),
  organization_id    uuid not null references public.organizations(id) on delete cascade default public.current_org_id(),
  project_id         uuid not null references public.projects(id) on delete cascade,
  number             int not null default 1,
  description        text not null,
  physical_indicator text,
  unit               text,
  quantity_planned   numeric(14,3) not null default 0,
  quantity_achieved  numeric(14,3) not null default 0,
  start_date         date,
  end_date           date,
  execution_description text,
  verification_means text,
  result_notes       text,
  status             text not null default 'nao_iniciada'
    check (status in ('nao_iniciada','em_andamento','cumprida','parcial','superada','nao_cumprida')),
  created_at         timestamptz not null default now()
);
create index if not exists idx_project_goals_project on public.project_goals(project_id);
create index if not exists idx_project_goals_org on public.project_goals(organization_id);

-- Cronograma de desembolso (repasses previstos e recebidos)
create table if not exists public.project_disbursements (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations(id) on delete cascade default public.current_org_id(),
  project_id       uuid not null references public.projects(id) on delete cascade,
  year             int not null,
  month            int not null check (month between 1 and 12),
  value_grantor    numeric(14,2) not null default 0,
  value_counterpart numeric(14,2) not null default 0,
  received         boolean not null default false,
  created_at       timestamptz not null default now()
);
create index if not exists idx_project_disb_project on public.project_disbursements(project_id);
create index if not exists idx_project_disb_org on public.project_disbursements(organization_id);

do $$
declare t text;
begin
  foreach t in array array['project_goals', 'project_disbursements'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('drop policy if exists %I on public.%I', t || '_write', t);
    execute format('create policy %I on public.%I for select using (organization_id = public.current_org_id())', t || '_select', t);
    execute format(
      'create policy %I on public.%I for all
         using (public.is_staff() and organization_id = public.current_org_id())
         with check (public.is_staff() and organization_id = public.current_org_id())', t || '_write', t);

    execute format('drop policy if exists billing_guard_insert on public.%I', t);
    execute format('drop policy if exists billing_guard_update on public.%I', t);
    execute format('drop policy if exists billing_guard_delete on public.%I', t);
    execute format('create policy billing_guard_insert on public.%I as restrictive for insert to authenticated with check (public.org_can_write(organization_id))', t);
    execute format('create policy billing_guard_update on public.%I as restrictive for update to authenticated using (public.org_can_write(organization_id)) with check (public.org_can_write(organization_id))', t);
    execute format('create policy billing_guard_delete on public.%I as restrictive for delete to authenticated using (public.org_can_write(organization_id))', t);

    execute format('drop trigger if exists enforce_org_%s on public.%I', t, t);
    execute format(
      'create trigger enforce_org_%s before insert or update of project_id, organization_id on public.%I
       for each row execute procedure public.enforce_same_org_as_project()', t, t);

    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

drop trigger if exists audit_project_goals on public.project_goals;
create trigger audit_project_goals after insert or update or delete on public.project_goals
  for each row execute procedure public.audit_row_change();
