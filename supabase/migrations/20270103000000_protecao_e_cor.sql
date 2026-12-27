-- Proteção do orçamento e cor padrão Índigo. Pode ser executada mais de uma vez.

-- Antes: excluir um item do orçamento apagava junto os lançamentos dele nas notas fiscais.
-- Agora o banco recusa. (Excluir o projeto inteiro continua apagando tudo.)
alter table public.invoice_items drop constraint if exists invoice_items_budget_item_id_fkey;
alter table public.invoice_items add constraint invoice_items_budget_item_id_fkey
  foreign key (budget_item_id) references public.budget_items(id) on delete no action deferrable initially deferred;

-- O azul antigo era o padrão e ficava gravado mesmo sem ninguém escolher:
-- volta para "sem escolha", que agora é o Índigo.
update public.organization_settings set brand_color = null where upper(brand_color) = '#3B82F6';
