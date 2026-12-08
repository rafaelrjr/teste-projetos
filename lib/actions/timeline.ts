'use server';

import { createClient } from '@/lib/supabase/server';

export type TimelineEvent = {
  id: string;
  date: string; // ISO date ou datetime
  label: string;
  type: 'projeto' | 'documento' | 'nf' | 'pagamento' | 'foto' | 'extrato';
};

export async function getProjectTimeline(projectId: string): Promise<TimelineEvent[]> {
  const supabase = await createClient();

  const [{ data: project }, { data: documents }, { data: invoices }, { data: photos }, { data: statements }] =
    await Promise.all([
      supabase.from('projects').select('created_at, signature_date, code').eq('id', projectId).single(),
      supabase.from('project_documents').select('id, file_name, doc_type, uploaded_at').eq('project_id', projectId),
      supabase
        .from('invoices')
        .select('id, supplier_name, invoice_number, issue_date, payment_status, payment_date, created_at')
        .eq('project_id', projectId),
      supabase.from('project_photos').select('id, caption, context, uploaded_at').eq('project_id', projectId),
      supabase
        .from('bank_statements')
        .select('id, period_start, period_end, file_path, uploaded_at')
        .eq('project_id', projectId),
    ]);

  const events: TimelineEvent[] = [];

  if (project) {
    events.push({
      id: 'criacao',
      date: project.created_at,
      label: `Projeto ${project.code} cadastrado no sistema`,
      type: 'projeto',
    });
    if (project.signature_date) {
      events.push({
        id: 'assinatura',
        date: project.signature_date,
        label: 'Assinatura do termo/edital',
        type: 'projeto',
      });
    }
  }

  for (const doc of documents ?? []) {
    events.push({
      id: `doc-${doc.id}`,
      date: doc.uploaded_at,
      label: `Documento anexado: ${doc.file_name}`,
      type: 'documento',
    });
  }

  for (const inv of invoices ?? []) {
    events.push({
      id: `nf-${inv.id}`,
      date: inv.issue_date ?? inv.created_at,
      label: `NF de ${inv.supplier_name}${inv.invoice_number ? ` (nº ${inv.invoice_number})` : ''} emitida`,
      type: 'nf',
    });
    if (inv.payment_status === 'pago' && inv.payment_date) {
      events.push({
        id: `pag-${inv.id}`,
        date: inv.payment_date,
        label: `Pagamento realizado — ${inv.supplier_name}`,
        type: 'pagamento',
      });
    }
  }

  for (const photo of photos ?? []) {
    events.push({
      id: `foto-${photo.id}`,
      date: photo.uploaded_at,
      label: photo.caption ? `Foto anexada: ${photo.caption}` : 'Foto de comprovação anexada',
      type: 'foto',
    });
  }

  for (const stmt of statements ?? []) {
    // Registros que são só "conta cadastrada" (sem arquivo/período ainda)
    // não geram evento na timeline — só quando o extrato é de fato anexado.
    if (!stmt.file_path || !stmt.period_start || !stmt.period_end) continue;
    events.push({
      id: `extrato-${stmt.id}`,
      date: stmt.uploaded_at,
      label: `Extrato bancário anexado (período ${stmt.period_start} a ${stmt.period_end})`,
      type: 'extrato',
    });
  }

  return events.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
}
