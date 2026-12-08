-- =====================================================================
-- Fase 2 (bloco 1) — Notas fiscais e comprovação de pagamento
-- =====================================================================
-- Decisão de modelagem: para o MVP da Fase 2, NF e comprovante de
-- pagamento vivem na MESMA tabela (uma nota fiscal com status de
-- pagamento), em vez de duas tabelas separadas (invoices + payments).
-- Isso é suficiente para o fluxo real da ILPI (compra -> NF -> paga) e
-- evita complexidade prematura; se no futuro for necessário registrar
-- pagamentos parciais/múltiplos por NF, separa-se em `payments` própria
-- sem quebrar o que já existe.
--
-- O arquivo da NF (PDF/imagem) e o comprovante de pagamento (quando
-- houver) são guardados no MESMO bucket já criado na Fase 1
-- ('project-documents'), dentro de uma subpasta por projeto — não é
-- necessário criar bucket novo nem novas políticas de Storage.

create type invoice_payment_status as enum ('pendente', 'pago');

create table public.invoices (
  id                    uuid primary key default uuid_generate_v4(),
  project_id            uuid not null references public.projects(id) on delete cascade,
  budget_item_id        uuid references public.budget_items(id) on delete set null,
  supplier_name         text not null,
  supplier_document     text,              -- CNPJ ou CPF do fornecedor
  invoice_number        text,
  issue_date            date,
  value                 numeric(14,2) not null default 0,
  file_path             text,              -- caminho da NF no bucket 'project-documents'
  payment_status        invoice_payment_status not null default 'pendente',
  payment_date          date,
  payment_proof_path    text,              -- caminho do comprovante de pagamento no mesmo bucket
  notes                 text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

comment on table public.invoices is 'Notas fiscais vinculadas a um projeto e, opcionalmente, a um item de orçamento específico. Inclui o status e comprovante de pagamento.';

create index idx_invoices_project on public.invoices(project_id);
create index idx_invoices_budget_item on public.invoices(budget_item_id);

create trigger set_updated_at_invoices
  before update on public.invoices
  for each row execute procedure extensions.moddatetime(updated_at);

alter table public.invoices enable row level security;

create policy "invoices_select" on public.invoices
  for select using (auth.role() = 'authenticated');
create policy "invoices_write" on public.invoices
  for all using (public.is_staff()) with check (public.is_staff());
