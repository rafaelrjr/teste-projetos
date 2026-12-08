-- =====================================================================
-- Correção — dados institucionais (nome/logo) visíveis sem login
-- =====================================================================
-- A logo e o nome da instituição precisam aparecer na tela de LOGIN (ou
-- seja, antes da pessoa estar autenticada) e na aba do navegador em
-- qualquer página, incluindo a de login. Nenhum desses dados é sensível
-- (é literalmente o que já fica público no rodapé de qualquer site
-- institucional), então liberamos a leitura para todos — só a ESCRITA
-- continua restrita a admin (política organization_settings_write não
-- muda).

drop policy if exists "organization_settings_select" on public.organization_settings;

create policy "organization_settings_select_public" on public.organization_settings
  for select using (true);
