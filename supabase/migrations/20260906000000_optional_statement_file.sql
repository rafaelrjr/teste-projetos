-- =====================================================================
-- Correção — permite cadastrar a conta (banco/agência/número) sem
-- precisar anexar um extrato com período na mesma hora
-- =====================================================================
alter table public.bank_statements alter column period_start drop not null;
alter table public.bank_statements alter column period_end drop not null;
alter table public.bank_statements alter column file_path drop not null;
