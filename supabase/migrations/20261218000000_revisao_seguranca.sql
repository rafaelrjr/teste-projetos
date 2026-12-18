-- Revisão geral (dez/2026): fecha brechas de permissão e de integridade entre organizações.
-- Pode ser executada mais de uma vez.

-- 1) Só ADMIN cria/edita perfis de usuário e altera os dados da instituição.
--    (Antes, "gestor" conseguia, via API direta, criar um perfil com papel admin.)
drop policy if exists "profiles_insert_admin" on public.profiles;
drop policy if exists "profiles_update_admin" on public.profiles;
create policy "profiles_insert_admin" on public.profiles
  for insert with check (public.is_admin() and organization_id = public.current_org_id());
create policy "profiles_update_admin" on public.profiles
  for update using (public.is_admin() and organization_id = public.current_org_id());

drop policy if exists "organization_settings_write" on public.organization_settings;
create policy "organization_settings_write" on public.organization_settings
  for all using (public.is_admin() and organization_id = public.current_org_id())
  with check (public.is_admin() and organization_id = public.current_org_id());

-- 2) Item de nota fiscal só pode apontar para item de orçamento da MESMA organização
--    e do MESMO projeto da nota.
create or replace function public.enforce_invoice_item_budget_item()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.budget_item_id is not null and not exists (
    select 1
    from public.budget_items b
    join public.invoices i on i.project_id = b.project_id
    where b.id = new.budget_item_id
      and i.id = new.invoice_id
      and b.organization_id = new.organization_id
  ) then
    raise exception 'O item de orçamento informado não pertence ao projeto desta nota fiscal.';
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_invoice_item_budget_item on public.invoice_items;
create trigger enforce_invoice_item_budget_item
  before insert or update of budget_item_id, invoice_id on public.invoice_items
  for each row execute procedure public.enforce_invoice_item_budget_item();

-- 3) A função que recalcula o executado passa a fixar o search_path.
create or replace function public.recalc_budget_item_executed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  affected_item_id uuid;
begin
  affected_item_id := coalesce(new.budget_item_id, old.budget_item_id);

  if affected_item_id is not null then
    update public.budget_items
    set
      quantity_executed = coalesce((select sum(quantity) from public.invoice_items where budget_item_id = affected_item_id), 0),
      total_value_executed = coalesce((select sum(total_value) from public.invoice_items where budget_item_id = affected_item_id), 0)
    where id = affected_item_id;
  end if;

  if TG_OP = 'UPDATE' and old.budget_item_id is distinct from new.budget_item_id and old.budget_item_id is not null then
    update public.budget_items
    set
      quantity_executed = coalesce((select sum(quantity) from public.invoice_items where budget_item_id = old.budget_item_id), 0),
      total_value_executed = coalesce((select sum(total_value) from public.invoice_items where budget_item_id = old.budget_item_id), 0)
    where id = old.budget_item_id;
  end if;

  return coalesce(new, old);
end;
$$;

-- 4) Regras básicas de dados (valem só para registros novos ou alterados;
--    "not valid" não reprova o que já existe).
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'projects_dates_ok') then
    alter table public.projects add constraint projects_dates_ok
      check (end_date is null or start_date is null or end_date >= start_date) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'invoice_items_positive') then
    alter table public.invoice_items add constraint invoice_items_positive
      check (quantity > 0 and unit_value >= 0) not valid;
  end if;
end $$;
