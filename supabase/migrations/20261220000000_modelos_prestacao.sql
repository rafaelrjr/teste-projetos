-- Modelo de prestação de contas por fonte de recurso.
-- NULL = o sistema escolhe pelo nome da fonte (ex.: "Emenda ..." => municipal).
alter table public.funding_sources add column if not exists report_template text;
alter table public.funding_sources drop constraint if exists funding_sources_report_template_check;
alter table public.funding_sources add constraint funding_sources_report_template_check
  check (report_template is null or report_template in ('municipal','estadual','empresa','doacao','generico'));
