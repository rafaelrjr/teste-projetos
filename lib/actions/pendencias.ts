'use server';

import { friendlyError } from '@/lib/utils/errors';
import { createClient } from '@/lib/supabase/server';
import { currentUserIsStaff } from '@/lib/auth/is-staff';
import { revalidatePath } from 'next/cache';
import { summarizeYields, type YieldEntry } from '@/lib/utils/yields';
import { CERT_WARNING_DAYS, expiryText, latestCertificates, todayInBrazil } from '@/lib/alerts/certificates';

const NO_PERMISSION =
  'Seu perfil não permite alterar este projeto. Peça ao administrador ou gestor da sua instituição.';

export type Pendency = {
  id: string;
  severity: 'urgente' | 'atencao' | 'info';
  description: string;
  projectCode?: string;
  projectId: string;
};

const URGENT_DAYS = 15;
const WARNING_DAYS = 30;

const dias = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`;

// "Hoje" sempre no horário de Brasília (o servidor roda em UTC) e comparação
// só entre datas, para o prazo não andar um dia depois das 21h.
function daysUntil(dateStr: string): number {
  const todayBR = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  const toUtcDay = (s: string) => {
    const [y, m, d] = s.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toUtcDay(dateStr.slice(0, 10)) - toUtcDay(todayBR)) / 86_400_000);
}

async function getDismissedKeys(supabase: Awaited<ReturnType<typeof createClient>>, projectId?: string): Promise<Set<string>> {
  let query = supabase.from('dismissed_pendencies').select('project_id, pendency_key');
  if (projectId) query = query.eq('project_id', projectId);
  const { data } = await query;
  return new Set((data ?? []).map((d) => `${d.project_id}:${d.pendency_key}`));
}

function filterDismissed(pendencies: Pendency[], dismissedKeys: Set<string>): Pendency[] {
  return pendencies.filter((p) => !dismissedKeys.has(`${p.projectId}:${p.id}`));
}

// Checklist automático de UM projeto — calculado a partir do que já foi
// cadastrado (itens, notas fiscais, fotos, contas), sem exigir marcação
// manual. Não substitui os "requisitos do edital" (esses continuam sendo
// cadastrados manualmente na Fase 1/4) — este checklist é sobre a
// COMPROVAÇÃO da execução em si.
export async function getProjectChecklist(projectId: string): Promise<Pendency[]> {
  const supabase = await createClient();

  const [{ data: project }, { data: budgetItems }, { data: invoices }, { data: photos }, { data: bankStatements }, { data: requirements }, dismissedKeys] =
    await Promise.all([
      supabase.from('projects').select('code, end_date, project_statuses(name, is_closed)').eq('id', projectId).single(),
      supabase.from('budget_items').select('id, item_name, quantity_executed').eq('project_id', projectId),
      supabase.from('invoices').select('id, payment_status, supplier_name').eq('project_id', projectId),
      supabase.from('project_photos').select('id, budget_item_ids').eq('project_id', projectId),
      supabase.from('bank_statements').select('id').eq('project_id', projectId),
      supabase.from('project_requirements').select('id, description, status').eq('project_id', projectId),
      getDismissedKeys(supabase, projectId),
    ]);

  const pendencies: Pendency[] = [];
  const status = project?.project_statuses as unknown as { name: string; is_closed: boolean } | null;
  const isActive = !!status && !status.is_closed;

  // Vigência do projeto
  if (isActive && project?.end_date) {
    const days = daysUntil(project.end_date);
    if (days <= URGENT_DAYS) {
      pendencies.push({
        id: 'vigencia',
        severity: 'urgente',
        projectId,
        description:
          days < 0
            ? `Vigência do projeto venceu há ${dias(Math.abs(days))}`
            : `Vigência do projeto vence em ${dias(days)}`,
      });
    } else if (days <= WARNING_DAYS) {
      pendencies.push({
        id: 'vigencia',
        severity: 'atencao',
        projectId,
        description: `Vigência do projeto vence em ${dias(days)}`,
      });
    }
  }

  // Notas fiscais com pagamento pendente
  for (const inv of invoices ?? []) {
    if (inv.payment_status === 'pendente') {
      pendencies.push({
        id: `pag-${inv.id}`,
        severity: 'atencao',
        projectId,
        description: `NF de ${inv.supplier_name} aguardando registro de pagamento`,
      });
    }
  }

  // Itens executados sem foto de comprovação
  for (const item of budgetItems ?? []) {
    if (item.quantity_executed > 0) {
      const hasPhoto = (photos ?? []).some((p) => p.budget_item_ids?.includes(item.id));
      if (!hasPhoto) {
        pendencies.push({
          id: `foto-${item.id}`,
          severity: 'info',
          projectId,
          description: `Item "${item.item_name}" ainda sem foto de comprovação`,
        });
      }
    }
  }

  // Nenhum extrato bancário anexado
  if (isActive && (bankStatements ?? []).length === 0) {
    pendencies.push({
      id: 'extrato',
      severity: 'info',
      projectId,
      description: 'Nenhum extrato bancário anexado para este projeto',
    });
  }

  // Metas do plano de trabalho
  if (isActive) {
    const { data: goalRows, error: goalError } = await supabase
      .from('project_goals')
      .select('id, number, end_date, status')
      .eq('project_id', projectId);
    if (!goalError) {
      if ((goalRows ?? []).length === 0) {
        pendencies.push({ id: 'metas', severity: 'info', projectId, description: 'Nenhuma meta cadastrada no plano de trabalho' });
      }
      for (const g of goalRows ?? []) {
        if (g.end_date && daysUntil(g.end_date) < 0 && !['cumprida', 'superada', 'parcial', 'nao_cumprida'].includes(g.status)) {
          pendencies.push({ id: `meta-${g.id}`, severity: 'atencao', projectId, description: `Meta ${g.number} passou do prazo sem situação final registrada` });
        }
      }
    }
  }

  // Certidões de fornecedores vencendo (sem a coluna no banco, a consulta falha e nada aparece)
  if (isActive) {
    const { data: certs } = await supabase
      .from('supplier_documents')
      .select('id, project_id, supplier_name, doc_type, expires_at')
      .eq('project_id', projectId)
      .not('expires_at', 'is', null);
    for (const c of latestCertificates(certs ?? [])) {
      const days = daysUntil(c.expires_at as string);
      if (days > CERT_WARNING_DAYS) continue;
      pendencies.push({
        id: `cert-${c.id}-${c.expires_at}`,
        severity: days <= 0 ? 'urgente' : 'atencao',
        projectId,
        description: `Certidão de ${c.supplier_name} ${expiryText(todayInBrazil(), c.expires_at as string)}`,
      });
    }
  }

  // Rendimentos ainda não devolvidos, na reta final ou depois do encerramento
  if (project && (!isActive || (project.end_date && daysUntil(project.end_date) <= WARNING_DAYS))) {
    const { data: yields } = await supabase.from('project_yields').select('kind, origin, amount').eq('project_id', projectId);
    const { pending } = summarizeYields((yields ?? []) as YieldEntry[]);
    if (pending > 0) {
      pendencies.push({
        id: 'rendimento',
        severity: 'atencao',
        projectId,
        description: `Falta devolver ${pending.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} de rendimentos ao financiador`,
      });
    }
  }

  // Requisitos do edital marcados como pendentes
  for (const req of requirements ?? []) {
    if (req.status === 'pendente') {
      pendencies.push({
        id: `req-${req.id}`,
        severity: 'atencao',
        projectId,
        description: req.description,
      });
    }
  }

  return filterDismissed(pendencies, dismissedKeys);
}

// Centro de pendências global — agrega os pontos mais urgentes de todos
// os projetos ativos, para exibir no dashboard.
export async function getGlobalPendencies(limit = 6): Promise<Pendency[]> {
  const supabase = await createClient();

  const [{ data: projects }, dismissedKeys] = await Promise.all([
    supabase.from('projects').select('id, code, end_date, project_statuses(name, is_closed)'),
    getDismissedKeys(supabase),
  ]);

  const activeProjects = (projects ?? []).filter((p) => {
    const status = p.project_statuses as unknown as { name: string; is_closed: boolean } | null;
    return !!status && !status.is_closed;
  });

  const pendencies: Pendency[] = [];

  for (const project of activeProjects) {
    if (project.end_date) {
      const days = daysUntil(project.end_date);
      if (days <= URGENT_DAYS) {
        pendencies.push({
          id: 'vigencia',
          severity: 'urgente',
          projectId: project.id,
          projectCode: project.code,
          description:
            days < 0
              ? `Vigência venceu há ${dias(Math.abs(days))}`
              : `Vigência vence em ${dias(days)}`,
        });
      } else if (days <= WARNING_DAYS) {
        pendencies.push({
          id: 'vigencia',
          severity: 'atencao',
          projectId: project.id,
          projectCode: project.code,
          description: `Vigência vence em ${dias(days)}`,
        });
      }
    }
  }

  const { data: pendingInvoices } = await supabase
    .from('invoices')
    .select('id, supplier_name, project_id, projects(code)')
    .eq('payment_status', 'pendente');

  for (const inv of pendingInvoices ?? []) {
    pendencies.push({
      id: `pag-${inv.id}`,
      severity: 'atencao',
      projectId: inv.project_id,
      projectCode: (inv.projects as unknown as { code: string } | null)?.code,
      description: `NF de ${inv.supplier_name} aguardando pagamento`,
    });
  }

  const activeById = new Map(activeProjects.map((p) => [p.id, p.code]));
  const { data: certs } = await supabase
    .from('supplier_documents')
    .select('id, project_id, supplier_name, doc_type, expires_at')
    .not('expires_at', 'is', null);
  for (const c of latestCertificates(certs ?? [])) {
    const days = daysUntil(c.expires_at as string);
    if (days > CERT_WARNING_DAYS || !activeById.has(c.project_id)) continue;
    pendencies.push({
      id: `cert-${c.id}-${c.expires_at}`,
      severity: days <= 0 ? 'urgente' : 'atencao',
      projectId: c.project_id,
      projectCode: activeById.get(c.project_id),
      description: `Certidão de ${c.supplier_name} ${expiryText(todayInBrazil(), c.expires_at as string)}`,
    });
  }

  // Ordena: urgente primeiro, depois atenção, depois informativo
  const order = { urgente: 0, atencao: 1, info: 2 };
  pendencies.sort((a, b) => order[a.severity] - order[b.severity]);

  return filterDismissed(pendencies, dismissedKeys).slice(0, limit);
}

// ---------------------------------------------------------------------
// Dispensar / restaurar avisos individuais
// ---------------------------------------------------------------------
export async function dismissPendency(projectId: string, pendencyKey: string) {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { error } = await supabase
    .from('dismissed_pendencies')
    .upsert({ project_id: projectId, pendency_key: pendencyKey, dismissed_by: user?.id ?? null }, { onConflict: 'project_id,pendency_key' });

  if (error) return { error: `Erro ao dispensar aviso: ${friendlyError(error)}` };

  revalidatePath(`/projetos/${projectId}`);
  revalidatePath('/dashboard');
  return { message: 'Aviso dispensado.' };
}

export async function listDismissedPendencies(projectId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('dismissed_pendencies')
    .select('id, pendency_key, dismissed_at')
    .eq('project_id', projectId)
    .order('dismissed_at', { ascending: false });

  if (error) throw new Error(error.message);
  return data;
}

export async function restorePendency(dismissedId: string, projectId: string) {
  if (!(await currentUserIsStaff())) return { error: NO_PERMISSION };

  const supabase = await createClient();
  const { data: removed, error } = await supabase.from('dismissed_pendencies').delete().eq('id', dismissedId).select('id');

  if (error) return { error: `Erro ao restaurar aviso: ${friendlyError(error)}` };
  if (!removed || removed.length === 0) return { error: NO_PERMISSION };

  revalidatePath(`/projetos/${projectId}`);
  revalidatePath('/dashboard');
  return { message: 'Aviso restaurado — volta a aparecer se a condição ainda for válida.' };
}
