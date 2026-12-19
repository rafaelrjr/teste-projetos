-- Página pública do QR Code (/verificar/...): agora cada projeto escolhe se ela
-- fica ligada e se mostra arquivos sensíveis (notas, comprovantes, extratos).
-- Começa DESLIGADA; quem tem permissão liga na página do projeto.
alter table public.projects
  add column if not exists public_verification_enabled boolean not null default false,
  add column if not exists public_verification_files boolean not null default false;
