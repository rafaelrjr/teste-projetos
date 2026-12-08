-- =====================================================================
-- Correção — tipo de termo selecionável (Termo de Fomento, Termo de
-- Colaboração etc.), separado do número do termo
-- =====================================================================

create type term_type as enum (
  'termo_fomento',
  'termo_colaboracao',
  'convenio',
  'contrato',
  'acordo_cooperacao',
  'outro'
);

alter table public.projects add column term_type term_type;

comment on column public.projects.term_type is 'Tipo do instrumento (Termo de Fomento, Termo de Colaboração etc.) — usado no cadastro e reaproveitado na impressão de etiquetas.';
