-- =====================================================================
-- Correção — uma foto = uma linha (não mais duplicada por item)
-- =====================================================================
-- Antes: selecionar vários itens numa foto criava uma linha em
-- project_photos POR ITEM (mesmo file_path repetido várias vezes).
-- Agora: uma única linha por foto, com a lista de itens relacionados
-- guardada em budget_item_ids (array) — a foto em si nunca é duplicada
-- no banco, só a referência de quais itens ela documenta.

alter table public.project_photos add column budget_item_ids uuid[] not null default '{}';

-- Consolida os dados existentes: agrupa as linhas duplicadas (mesmo
-- file_path = mesma foto) numa única linha, juntando os budget_item_id
-- de cada uma no novo array. Usa array_agg(... order by id) em vez de
-- min(id) porque o Postgres não tem uma função MIN para o tipo uuid.
with grouped as (
  select
    file_path,
    array_agg(budget_item_id) filter (where budget_item_id is not null) as item_ids,
    (array_agg(id order by id))[1] as keep_id
  from public.project_photos
  group by file_path
)
update public.project_photos p
set budget_item_ids = coalesce(g.item_ids, '{}')
from grouped g
where p.id = g.keep_id;

-- Remove as linhas duplicadas (mesma foto, id diferente da linha que ficou)
delete from public.project_photos p
using (
  select file_path, (array_agg(id order by id))[1] as keep_id
  from public.project_photos
  group by file_path
) g
where p.file_path = g.file_path and p.id <> g.keep_id;

alter table public.project_photos drop column budget_item_id;
