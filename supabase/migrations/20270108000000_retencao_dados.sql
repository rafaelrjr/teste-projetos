-- Retenção: dados de instituição sem assinatura são guardados por 90 dias, com avisos por e-mail.
alter table public.organizations
  add column if not exists inactive_since date,
  add column if not exists retention_stage int not null default 0,
  add column if not exists retention_final_at date;

-- Só o servidor chama, depois da confirmação do dono. Confere de novo todas as condições.
create or replace function public.purge_organization(p_org uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  o record;
  t text;
  n bigint;
  total bigint;
  today date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  select * into o from public.organizations where id = p_org for update;
  if not found then raise exception 'Instituição não encontrada.'; end if;
  if exists (select 1 from public.subscriptions s where s.organization_id = p_org and s.status = 'courtesy')
     or public.org_can_write(p_org) is distinct from false then
    raise exception 'Esta instituição está ativa e não pode ser excluída.';
  end if;
  if o.inactive_since is null or o.inactive_since > today - 90
     or o.retention_final_at is null or o.retention_final_at > today - 7 then
    raise exception 'O prazo de 90 dias ou o aviso final ainda não se cumpriu.';
  end if;

  -- Apaga de todas as tabelas com organization_id (menos as que só perdem o vínculo, como o
  -- histórico de cobrança e do dono). Repete até sobrar nada, respeitando as dependências.
  for pass in 1..10 loop
    total := 0;
    for t in
      select c.table_name from information_schema.columns c
      join information_schema.tables tb on tb.table_schema = c.table_schema and tb.table_name = c.table_name and tb.table_type = 'BASE TABLE'
      where c.table_schema = 'public' and c.column_name = 'organization_id'
        and not exists (
          select 1 from pg_constraint k
          where k.contype = 'f' and k.confdeltype = 'n'
            and k.conrelid = format('public.%I', c.table_name)::regclass
            and k.confrelid = 'public.organizations'::regclass)
    loop
      begin
        execute format('delete from public.%I where organization_id = $1', t) using p_org;
        get diagnostics n = row_count;
        total := total + n;
      exception when foreign_key_violation then
        total := total + 1; -- tenta de novo na próxima volta
      end;
    end loop;
    exit when total = 0;
  end loop;

  delete from public.organizations where id = p_org;
end;
$$;
revoke all on function public.purge_organization(uuid) from public, anon, authenticated;
grant execute on function public.purge_organization(uuid) to service_role;
