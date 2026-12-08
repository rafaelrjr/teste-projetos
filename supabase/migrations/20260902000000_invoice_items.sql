-- =====================================================================
-- Correção — uma nota fiscal pode cobrir vários itens do orçamento
-- =====================================================================
-- Antes: invoices.budget_item_id vinculava a NF a UM único item.
-- Na prática, uma NF frequentemente cobre vários itens diferentes (e um
-- comprovante de pagamento cobre uma NF inteira, que por sua vez pode
-- cobrir vários itens). Agora a NF vira o "cabeçalho" (fornecedor,
-- número, data, valor total, pagamento) e uma nova tabela
-- `invoice_items` guarda o detalhamento: quais itens, quanto de cada um.
--
-- Isso também resolve a "baixa" da execução: quantity_executed
-- (execução física) deixa de ser editada manualmente e passa a ser,
-- assim como total_value_executed já era, calculada automaticamente —
-- agora a partir da soma dos lançamentos em invoice_items, não mais das
-- notas fiscais diretamente.

create table public.invoice_items (
  id              uuid primary key default uuid_generate_v4(),
  invoice_id      uuid not null references public.invoices(id) on delete cascade,
  budget_item_id  uuid not null references public.budget_items(id) on delete cascade,
  quantity        numeric(12,2) not null,
  unit_value      numeric(14,2) not null,
  total_value     numeric(14,2) not null,
  created_at      timestamptz not null default now()
);

comment on table public.invoice_items is 'Detalhamento de uma nota fiscal por item de orçamento — quantidade e valor de CADA item que aquela NF está cobrindo. É essa soma que dá baixa (executa) o item.';

create index idx_invoice_items_invoice on public.invoice_items(invoice_id);
create index idx_invoice_items_budget_item on public.invoice_items(budget_item_id);

alter table public.invoice_items enable row level security;

create policy "invoice_items_select" on public.invoice_items
  for select using (auth.role() = 'authenticated');
create policy "invoice_items_write" on public.invoice_items
  for all using (public.is_staff()) with check (public.is_staff());

-- ---------------------------------------------------------------------
-- Migra os dados existentes: cada NF que já tinha budget_item_id vira
-- um lançamento em invoice_items. Como o modelo antigo não tinha
-- "quantidade" nenhuma (só valor), usamos quantidade = 1 como valor
-- neutro só para não deixar o campo (obrigatório) vazio — o valor
-- financeiro migrado é o real, o que muda é só a interpretação da
-- quantidade para notas fiscais antigas. Revise essas quantidades
-- manualmente se quiser mais precisão histórica.
-- ---------------------------------------------------------------------
insert into public.invoice_items (invoice_id, budget_item_id, quantity, unit_value, total_value)
select id, budget_item_id, 1, value, value
from public.invoices
where budget_item_id is not null;

-- ---------------------------------------------------------------------
-- Substitui o trigger antigo (baseado em invoices.budget_item_id) por
-- um baseado em invoice_items — cobre quantidade E valor agora.
-- ---------------------------------------------------------------------
drop trigger if exists trg_invoices_recalc_executed on public.invoices;
drop function if exists public.recalc_budget_item_executed();

create or replace function public.recalc_budget_item_executed()
returns trigger
language plpgsql
security definer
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

  -- Se o item vinculado do lançamento mudou, recalcula também o item antigo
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

create trigger trg_invoice_items_recalc_executed
  after insert or update or delete on public.invoice_items
  for each row execute procedure public.recalc_budget_item_executed();

-- Recalcula tudo do zero (cobre os dados migrados acima).
update public.budget_items bi
set
  quantity_executed = coalesce((select sum(quantity) from public.invoice_items where budget_item_id = bi.id), 0),
  total_value_executed = coalesce((select sum(total_value) from public.invoice_items where budget_item_id = bi.id), 0);

-- budget_item_id na própria invoice não é mais usado (virou invoice_items) —
-- removido para não confundir no futuro.
alter table public.invoices drop column if exists budget_item_id;
