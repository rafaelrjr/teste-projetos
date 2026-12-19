import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { startBackup, stepBackup } from '@/lib/backup/engine';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

// Tempo total desta chamada (a Vercel limita a 60 s). Quem não terminar continua
// na chamada seguinte — cada backup retoma de onde parou.
const TOTAL_BUDGET_MS = 50_000;
const MIN_STEP_MS = 5_000;

// Chamada todo dia pela Vercel (ver vercel.json). Para CADA organização com
// backup programado ligado, faz um backup quando já passaram "X" dias desde o
// último concluído; se um ficou pela metade, continua de onde parou.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 });
  }

  const startedAt = Date.now();
  const admin = createAdminClient();
  const { data: enabledRaw } = await admin.from('backup_settings').select('*').eq('enabled', true);

  // Só instituições cujo plano inclui backup automático; o intervalo mínimo vem do plano.
  const { data: subs } = await admin.from('subscriptions').select('organization_id, plans(features, limits)');
  type PlanInfo = { features: { backup_auto?: boolean }; limits: { backup_min_days?: number } } | null;
  const planByOrg = new Map<string, PlanInfo>(
    (subs ?? []).map((s) => [s.organization_id as string, s.plans as unknown as PlanInfo])
  );
  const enabledOrgs = (enabledRaw ?? [])
    .filter((b) => {
      const plan = planByOrg.get(b.organization_id as string);
      return !plan || plan.features?.backup_auto === true; // sem assinatura registrada: mantém o comportamento antigo
    })
    .map((b) => {
      const minDays = planByOrg.get(b.organization_id as string)?.limits?.backup_min_days;
      return minDays ? { ...b, interval_days: Math.max(b.interval_days, minDays) } : b;
    });

  const results: Record<string, unknown>[] = [];

  for (const settings of enabledOrgs ?? []) {
    const remaining = TOTAL_BUDGET_MS - (Date.now() - startedAt);
    if (remaining < MIN_STEP_MS) {
      results.push({ organization: settings.organization_id, skipped: 'Sem tempo nesta chamada; continua na próxima.' });
      continue;
    }

    try {
      const orgId = settings.organization_id as string;
      const { data: running } = await admin
        .from('backups')
        .select('id')
        .eq('organization_id', orgId)
        .eq('status', 'running')
        .limit(1);
      let backupId: string | null = running?.[0]?.id ?? null;

      if (!backupId) {
        const { data: last } = await admin
          .from('backups')
          .select('created_at')
          .eq('organization_id', orgId)
          .eq('status', 'completed')
          .order('created_at', { ascending: false })
          .limit(1);
        const lastAt = last?.[0] ? new Date(last[0].created_at).getTime() : 0;
        const dueAt = lastAt + settings.interval_days * 24 * 60 * 60 * 1000 - 2 * 60 * 60 * 1000; // tolerância de 2h
        if (Date.now() < dueAt) {
          results.push({ organization: orgId, skipped: 'Ainda não é hora do próximo backup.' });
          continue;
        }
        backupId = (await startBackup('automatico', orgId)).id;
      }

      const budget = Math.max(MIN_STEP_MS, TOTAL_BUDGET_MS - (Date.now() - startedAt) - 5_000);
      const row = await stepBackup(backupId, budget, orgId);
      results.push({ organization: orgId, id: row.id, status: row.status, files: `${row.files_done}/${row.files_total}` });
    } catch (e) {
      // Falha de uma organização não pode impedir o backup das outras.
      results.push({ organization: settings.organization_id, error: e instanceof Error ? e.message : 'Erro desconhecido' });
    }
  }

  return NextResponse.json({ results });
}
