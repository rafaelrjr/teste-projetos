-- =====================================================================
-- Correção — Executado (financeiro) passa a ser automático
-- =====================================================================
-- Antes, budget_items.total_value_executed só mudava se alguém editasse
-- manualmente. Isso causava a impressão de que "não atualiza", porque
-- cadastrar uma nota fiscal não refletia lá. Agora um trigger recalcula
-- esse valor automaticamente sempre que uma nota fiscal é criada,
-- alterada ou removida — não importa por qual tela isso aconteça.
--
-- quantity_executed (execução FÍSICA) continua sendo editada manualmente
-- (é uma contagem que a IA/sistema não tem como inferir sozinha),
-- enquanto total_value_executed (execução FINANCEIRA) passa a ser
-- sempre a soma das notas fiscais vinculadas àquele item.

create or replace function public.recalc_budget_item_executed()
returns trigger
language plpgsql
security definer
as $$
begin
  if TG_OP = 'DELETE' then
    if old.budget_item_id is not null then
      update public.budget_items
      set total_value_executed = coalesce(
        (select sum(value) from public.invoices where budget_item_id = old.budget_item_id), 0
      )
      where id = old.budget_item_id;
    end if;
    return old;
  end if;

  if new.budget_item_id is not null then
    update public.budget_items
    set total_value_executed = coalesce(
      (select sum(value) from public.invoices where budget_item_id = new.budget_item_id), 0
    )
    where id = new.budget_item_id;
  end if;

  -- Se o item vinculado mudou (NF movida de um item para outro), recalcula
  -- também o item anterior, que perdeu essa nota fiscal.
  if TG_OP = 'UPDATE' and old.budget_item_id is not null and old.budget_item_id is distinct from new.budget_item_id then
    update public.budget_items
    set total_value_executed = coalesce(
      (select sum(value) from public.invoices where budget_item_id = old.budget_item_id), 0
    )
    where id = old.budget_item_id;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_invoices_recalc_executed on public.invoices;
create trigger trg_invoices_recalc_executed
  after insert or update or delete on public.invoices
  for each row execute procedure public.recalc_budget_item_executed();

-- Recalcula os valores já existentes (caso já existam notas fiscais
-- cadastradas antes desta correção).
update public.budget_items bi
set total_value_executed = coalesce(
  (select sum(value) from public.invoices where budget_item_id = bi.id), 0
);
