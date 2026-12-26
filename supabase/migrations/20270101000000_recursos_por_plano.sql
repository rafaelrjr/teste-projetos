-- Novos recursos controlados por plano: roteiro dos portais e impressão do projeto.
-- Essencial fica sem eles; Profissional, Completo e Cortesia ganham.
update public.plans set features = features || '{"portal_guide":false,"print_project":false}'::jsonb where key = 'essencial';
update public.plans set features = features || '{"portal_guide":true,"print_project":true}'::jsonb where key in ('profissional','completo','cortesia');
