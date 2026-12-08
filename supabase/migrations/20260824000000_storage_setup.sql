-- =====================================================================
-- Storage — bucket de documentos dos projetos
-- =====================================================================
-- Bucket privado (não é acessível por URL pública direta); o acesso é
-- feito sempre gerando uma URL assinada temporária a partir do backend,
-- respeitando as mesmas regras de RLS do restante do sistema.

insert into storage.buckets (id, name, public)
values ('project-documents', 'project-documents', false)
on conflict (id) do nothing;

-- Convenção de caminho dos arquivos dentro do bucket:
--   {project_id}/{uuid}-{nome_original}
-- Isso evita colisão de nomes e mantém os arquivos de cada projeto
-- agrupados numa "pasta" própria dentro do bucket.

create policy "project_documents_storage_select"
  on storage.objects for select
  using (bucket_id = 'project-documents' and auth.role() = 'authenticated');

create policy "project_documents_storage_insert"
  on storage.objects for insert
  with check (bucket_id = 'project-documents' and public.is_staff());

create policy "project_documents_storage_delete"
  on storage.objects for delete
  using (bucket_id = 'project-documents' and public.is_staff());
