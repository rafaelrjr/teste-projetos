-- Novos preços e cota de IA por MÊS (antes era por dia).
update public.plans set price_cents = 10900,
  limits = (limits - 'ai_per_day') || '{"ai_per_month": 0}'::jsonb where key = 'essencial';
update public.plans set price_cents = 16900,
  limits = (limits - 'ai_per_day') || '{"ai_per_month": 40}'::jsonb where key = 'profissional';
update public.plans set price_cents = 29900,
  limits = (limits - 'ai_per_day') || '{"ai_per_month": 150}'::jsonb where key = 'completo';
update public.plans set limits = (limits - 'ai_per_day') || '{"ai_per_month": 150}'::jsonb where key = 'cortesia';
