-- =====================================================================
-- Correção — simplifica extratos bancários (sem "conta" separada)
-- =====================================================================
-- O modelo anterior exigia cadastrar uma "conta bancária" (com tipo,
-- banco, agência) antes de poder anexar um extrato nela. Na prática
-- isso era um passo a mais desnecessário — o pedido é simples: anexar o
-- PDF do extrato e indicar se é de conta corrente ou investimento.
--
-- bank_statements passa a carregar essa informação diretamente
-- (account_type + dados do banco, todos opcionais exceto o tipo), e a
-- tabela bank_accounts deixa de ser necessária.

alter table public.bank_statements
  add column account_type bank_account_type,
  add column bank_name text,
  add column agency text,
  add column account_number text;

-- Migra os dados que já existiam (extrato -> conta -> tipo/banco)
update public.bank_statements bs
set
  account_type = ba.account_type,
  bank_name = ba.bank_name,
  agency = ba.agency,
  account_number = ba.account_number
from public.bank_accounts ba
where ba.id = bs.bank_account_id;

-- Qualquer extrato órfão (não deveria existir, mas por segurança) vira
-- "corrente" por padrão em vez de ficar com o campo obrigatório vazio.
update public.bank_statements set account_type = 'corrente' where account_type is null;

alter table public.bank_statements alter column account_type set not null;
alter table public.bank_statements drop column bank_account_id;

drop table if exists public.bank_accounts cascade;
