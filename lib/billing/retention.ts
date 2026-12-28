// Regras da retenção de dados (funções puras, para testar sem banco).
// Datas no formato AAAA-MM-DD.

export const RETENTION_DAYS = 90;
export const FINAL_NOTICE_DAYS = 7;

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const daysFrom = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);

// Aviso que já deveria ter saído: 1 = entrada em modo consulta, 2 = faltam 30 dias, 3 = faltam 7.
export function noticeStage(inactiveSince: string, today: string): 1 | 2 | 3 {
  const days = daysFrom(inactiveSince, today);
  return days >= RETENTION_DAYS - FINAL_NOTICE_DAYS ? 3 : days >= 60 ? 2 : 1;
}

// Data a partir da qual pode excluir. Se o aviso final atrasou, o prazo anda junto.
export function deletionDate(inactiveSince: string, finalNoticeAt: string | null): string {
  const base = addDays(inactiveSince, RETENTION_DAYS);
  if (!finalNoticeAt) return base;
  const afterNotice = addDays(finalNoticeAt, FINAL_NOTICE_DAYS);
  return afterNotice > base ? afterNotice : base;
}

export function canDelete(o: { inactive_since: string | null; retention_final_at: string | null }, today: string): boolean {
  return Boolean(o.inactive_since && o.retention_final_at && today >= deletionDate(o.inactive_since, o.retention_final_at));
}

export const brDate = (d: string) => d.split('-').reverse().join('/');
