-- Ajustes de acesso. Pode ser executada mais de uma vez.

-- 1) Logos: cada instituição só lista/baixa os arquivos dela (o endereço público da logo continua funcionando).
drop policy if exists "organization_assets_select" on storage.objects;
create policy "organization_assets_select" on storage.objects
  for select to authenticated using (
    bucket_id = 'organization-assets' and (
      (storage.foldername(name))[1] = public.current_org_id()::text
      or name in (select logo_path from public.organization_settings where organization_id = public.current_org_id())
    )
  );

-- 2) Assinatura cancelada sem data de fim de período ficava liberada para sempre.
create or replace function public.org_can_write(p_org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select case s.status
      when 'courtesy' then true
      when 'active'   then s.current_period_end is null or s.current_period_end + interval '10 days' >= now()
      when 'trialing' then coalesce(s.trial_ends_at, now()) >= now()
      when 'past_due' then coalesce(s.grace_until, now()) >= now()
      when 'canceled' then coalesce(s.current_period_end, s.trial_ends_at) >= now()
      else false end
    from public.subscriptions s where s.organization_id = p_org
  ), true);
$$;
