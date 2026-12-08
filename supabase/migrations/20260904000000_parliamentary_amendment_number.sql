-- =====================================================================
-- Correção — número da emenda parlamentar
-- =====================================================================
alter table public.projects add column parliamentary_amendment_number text;

comment on column public.projects.parliamentary_amendment_number is 'Número da emenda parlamentar — preenchido só quando a fonte de recurso é Emenda Parlamentar. Aparece também na etiqueta, quando marcado.';
