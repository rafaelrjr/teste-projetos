-- Status configuráveis: quais encerram o projeto e qual conta como "em execução".
alter table public.project_statuses add column if not exists is_closed boolean not null default false;
alter table public.project_statuses add column if not exists is_running boolean not null default false;

update public.project_statuses set is_closed = true  where name in ('Encerrado', 'Cancelado') and is_closed = false;
update public.project_statuses set is_running = true where name = 'Em execução' and is_running = false;

-- Organizações novas (seed padrão) já nascem com os marcadores certos.
create or replace function public.project_status_defaults()
returns trigger language plpgsql as $$
begin
  if new.name in ('Encerrado', 'Cancelado') then new.is_closed := true; end if;
  if new.name = 'Em execução' then new.is_running := true; end if;
  return new;
end $$;

drop trigger if exists project_status_defaults on public.project_statuses;
create trigger project_status_defaults before insert on public.project_statuses
  for each row execute function public.project_status_defaults();
