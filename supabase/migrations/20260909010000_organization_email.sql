-- E-mail institucional (ex: setor de compras), usado no cabeçalho de
-- documentos gerados pelo sistema, como a Declaração de Recebimento de
-- Mercadorias.
alter table public.organization_settings add column email text;

comment on column public.organization_settings.email is 'E-mail institucional (ex: setor de compras) exibido em documentos gerados, como a declaração de recebimento de mercadorias.';
