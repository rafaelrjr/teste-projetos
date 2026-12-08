-- =====================================================================
-- Fase 4 (bloco 2) — Gerador de projetos via IA
-- =====================================================================
-- O rascunho gerado pela IA fica guardado como texto (markdown) no
-- próprio projeto, junto com a lista de inconsistências apontadas no
-- momento da geração — não criamos uma tabela nova para isso porque é
-- um único documento por projeto, editável pelo usuário depois de criado.

alter table public.projects
  add column ai_draft text,
  add column ai_draft_warnings jsonb,
  add column ai_draft_generated_at timestamptz;

comment on column public.projects.ai_draft is 'Rascunho do projeto gerado por IA (markdown) — usado quando o projeto nasce a partir do gerador de projetos, editável livremente depois.';
comment on column public.projects.ai_draft_warnings is 'Lista de inconsistências apontadas pela IA no momento da geração (ex: valor acima do limite do edital), para referência futura.';
