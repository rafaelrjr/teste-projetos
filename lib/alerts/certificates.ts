// Validade das certidões (funções puras).
import { daysBetween } from './rules';

export const CERT_WARNING_DAYS = 10;

type Doc = { id: string; project_id: string; supplier_name: string; doc_type: string; expires_at?: string | null };

// Se o mesmo fornecedor tem uma certidão mais nova do mesmo tipo no projeto, a antiga não avisa mais.
export function latestCertificates<T extends Doc>(docs: T[]): T[] {
  const best = new Map<string, T>();
  for (const d of docs) {
    if (!d.expires_at) continue;
    const key = `${d.project_id}|${d.supplier_name.trim().toLowerCase()}|${d.doc_type}`;
    const current = best.get(key);
    if (!current || d.expires_at > (current.expires_at as string)) best.set(key, d);
  }
  return [...best.values()];
}

// "vence em 3 dias", "vence hoje", "venceu há 2 dias"
export function expiryText(today: string, expiresAt: string): string {
  const days = daysBetween(today, expiresAt);
  if (days === 0) return 'vence hoje';
  const n = Math.abs(days);
  const word = n === 1 ? 'dia' : 'dias';
  return days > 0 ? `vence em ${n} ${word}` : `venceu há ${n} ${word}`;
}

// Marco do e-mail: 10 dias antes e no vencimento. Vencida há muito tempo não repete.
export function certificateMark(today: string, expiresAt: string): number | null {
  const days = daysBetween(today, expiresAt);
  if (days > CERT_WARNING_DAYS || days < -3) return null;
  return days <= 0 ? 0 : CERT_WARNING_DAYS;
}

export const todayInBrazil = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
