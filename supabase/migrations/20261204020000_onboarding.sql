-- Assistente de configuração inicial: marca quando a instituição concluiu o
-- passo a passo. Instituições que já existem (ex.: Dom Bosco) são marcadas como
-- concluídas para não verem o assistente; as novas começam com NULL.
alter table public.organization_settings
  add column if not exists onboarding_completed_at timestamptz;

update public.organization_settings
   set onboarding_completed_at = now()
 where onboarding_completed_at is null;
