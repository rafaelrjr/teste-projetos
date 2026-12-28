-- Validade opcional nos documentos de fornecedor (certidões).
alter table public.supplier_documents add column if not exists expires_at date;
