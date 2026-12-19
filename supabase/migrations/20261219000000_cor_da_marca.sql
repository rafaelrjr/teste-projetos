-- Cor da marca de cada instituição (aplicada em botões, links e destaques).
alter table public.organization_settings
  add column if not exists brand_color text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'organization_settings_brand_color_hex') then
    alter table public.organization_settings
      add constraint organization_settings_brand_color_hex
      check (brand_color is null or brand_color ~ '^#[0-9A-Fa-f]{6}$');
  end if;
end $$;

-- A tela de login também usa a cor (resolvida antes do login).
drop function if exists public.get_public_branding(text, text);
create or replace function public.get_public_branding(p_host text, p_slug text)
returns table (organization_id uuid, company_name text, logo_path text, brand_color text)
language sql
security definer
stable
set search_path = public
as $$
  with matched as (
    select o.id from public.organizations o
    where o.active
      and ((p_host is not null and o.custom_domain = lower(p_host))
        or (p_slug is not null and o.slug = lower(p_slug)))
    limit 1
  ), fallback as (
    select o.id from public.organizations o
    where o.active
      and not exists (select 1 from matched)
      and (select count(*) from public.organizations where active) = 1
  )
  select s.organization_id, s.company_name, s.logo_path, s.brand_color
  from public.organization_settings s
  where s.organization_id in (select id from matched union all select id from fallback)
  limit 1;
$$;

grant execute on function public.get_public_branding(text, text) to anon, authenticated;
