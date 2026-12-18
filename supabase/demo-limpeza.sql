-- Remove TODOS os dados de demonstração (as 3 instituições fictícias e seus usuários).
delete from auth.users where email like '%@amigos.example.com' or email like '%@larvidanova.example.com' or email like '%@esportetodos.example.com';
do $$
declare r uuid;
begin
  for r in select id from public.organizations where slug in ('amigos-crianca','lar-vida-nova','esporte-todos') loop
    delete from public.invoice_items where organization_id=r;
    delete from public.invoices where organization_id=r;
    delete from public.project_requirements where organization_id=r;
    delete from public.bank_statements where organization_id=r;
    delete from public.budget_items where organization_id=r;
    delete from public.projects where organization_id=r;
    delete from public.profiles where organization_id=r;
    delete from public.vocabulary_items where organization_id=r;
    delete from public.funding_sources where organization_id=r;
    delete from public.project_statuses where organization_id=r;
    delete from public.backup_settings where organization_id=r;
    delete from public.organization_settings where organization_id=r;
    delete from public.organizations where id=r;
  end loop;
end $$;
select 'OK – demonstração removida' as resultado;
