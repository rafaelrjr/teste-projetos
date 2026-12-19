-- Registro automático de quem criou, alterou ou excluiu dados importantes.
-- Alimenta audit_logs (só administrador/gestor leem; ninguém altera pela API).
create or replace function public.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  rec jsonb;
  who uuid;
begin
  rec := to_jsonb(case when TG_OP = 'DELETE' then old else new end);
  select id into who from public.profiles where id = auth.uid();

  insert into public.audit_logs (table_name, record_id, action, changed_by, old_data, new_data, organization_id)
  values (
    TG_TABLE_NAME,
    (rec ->> 'id')::uuid,
    lower(TG_OP),
    who,
    case when TG_OP in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when TG_OP in ('INSERT', 'UPDATE') then to_jsonb(new) end,
    (rec ->> 'organization_id')::uuid
  );
  return null;
end;
$$;

revoke all on function public.audit_row_change() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['projects', 'budget_items', 'invoices', 'invoice_items', 'project_requirements', 'bank_statements', 'profiles']
  loop
    execute format('drop trigger if exists audit_%1$s on public.%1$I', t);
    execute format(
      'create trigger audit_%1$s after insert or update or delete on public.%1$I for each row execute procedure public.audit_row_change()', t);
  end loop;
end $$;

-- Se um perfil for removido um dia, o histórico fica (sem o nome de quem fez).
alter table public.audit_logs drop constraint if exists audit_logs_changed_by_fkey;
alter table public.audit_logs add constraint audit_logs_changed_by_fkey
  foreign key (changed_by) references public.profiles(id) on delete set null;
