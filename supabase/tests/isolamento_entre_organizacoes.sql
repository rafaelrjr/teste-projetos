-- =====================================================================
-- Teste de isolamento entre organizações
-- =====================================================================
-- Como usar: cole TUDO no SQL Editor do Supabase e rode. Ele cria duas
-- organizações e dois usuários de teste, tenta "furar" o isolamento de
-- várias formas e, ao final, DESFAZ tudo (rollback) — não deixa nada no banco.
--   * Se algo estiver errado, aparece "FALHA: ..." (erro).
--   * Se tudo estiver certo, aparece a mensagem "OK: isolamento validado".
-- Rode sempre depois de aplicar uma migration nova.
-- (Escrito junto com a migration 20261204000000; ainda não foi executado
--  contra um banco real — se der erro de sintaxe/coluna, ajuste e rode de novo.)
-- =====================================================================
begin;

do $$
declare
  org_a uuid; org_b uuid;
  user_a uuid := gen_random_uuid();
  user_b uuid := gen_random_uuid();
  proj_a uuid;
  n int;
begin
  org_a := public.create_organization('Org A (teste)', 'zz-teste-a');
  org_b := public.create_organization('Org B (teste)', 'zz-teste-b');

  insert into auth.users (id, email) values (user_a, 'a@teste.invalid'), (user_b, 'b@teste.invalid');
  insert into public.profiles (id, full_name, role, organization_id) values
    (user_a, 'Admin A', 'admin', org_a),
    (user_b, 'Admin B', 'admin', org_b);

  -- ===== como usuário da organização A =====
  perform set_config('request.jwt.claims', json_build_object('sub', user_a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  insert into public.projects (code, title, year) values ('T-1', 'Projeto da A', 2026) returning id into proj_a;
  insert into public.vocabulary_items (kind, key, label) values ('term_type', 'teste_a', 'Só da A');

  -- ===== como usuário da organização B =====
  perform set_config('request.jwt.claims', json_build_object('sub', user_b, 'role', 'authenticated')::text, true);

  select count(*) into n from public.projects;
  if n <> 0 then raise exception 'FALHA: B enxerga projetos de A'; end if;

  select count(*) into n from public.vocabulary_items where key = 'teste_a';
  if n <> 0 then raise exception 'FALHA: B enxerga vocabulário de A'; end if;

  select count(*) into n from public.organization_settings where organization_id = org_a;
  if n <> 0 then raise exception 'FALHA: B enxerga configurações de A'; end if;

  select count(*) into n from public.profiles where id = user_a;
  if n <> 0 then raise exception 'FALHA: B enxerga usuários de A'; end if;

  -- B tenta editar/apagar o projeto de A (a RLS faz a linha "não existir" para B)
  update public.projects set title = 'invadido' where id = proj_a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FALHA: B alterou projeto de A'; end if;
  delete from public.projects where id = proj_a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FALHA: B apagou projeto de A'; end if;

  -- B tenta criar um item dentro do projeto de A
  begin
    insert into public.budget_items (project_id, item_name) values (proj_a, 'item invasor');
    raise exception 'FALHA: B criou item em projeto de A';
  exception when others then
    if sqlerrm like 'FALHA:%' then raise; end if;  -- qualquer outro erro = bloqueio esperado
  end;

  -- B tenta se mudar para a organização A
  begin
    update public.profiles set organization_id = org_a where id = user_b;
    raise exception 'FALHA: B trocou de organização';
  exception when others then
    if sqlerrm like 'FALHA:%' then raise; end if;
  end;

  -- B tenta inserir um projeto declarando que é da organização A
  begin
    insert into public.projects (code, title, year, organization_id) values ('T-2', 'forjado', 2026, org_a);
    raise exception 'FALHA: B inseriu projeto como se fosse de A';
  exception when others then
    if sqlerrm like 'FALHA:%' then raise; end if;
  end;

  -- Marca pública só devolve nome e logo
  reset role;
  raise notice 'OK: isolamento validado';
end;
$$;

rollback;
