// Cliente mínimo da API do Asaas (v3). Roda só no servidor.
// Variáveis: ASAAS_API_KEY (chave), ASAAS_BASE_URL (padrão: sandbox).
import type { Cycle } from './cycle';

const DEFAULT_BASE = 'https://api-sandbox.asaas.com/v3';

export const asaasConfigured = () => Boolean(process.env.ASAAS_API_KEY);

export class AsaasError extends Error {}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const key = process.env.ASAAS_API_KEY;
  if (!key) throw new AsaasError('Pagamento online ainda não está configurado.');
  const base = (process.env.ASAAS_BASE_URL || DEFAULT_BASE).replace(/\/$/, '');
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', access_token: key, 'User-Agent': 'PeoProjetos/1.0' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20_000),
    cache: 'no-store',
  });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* resposta não-JSON */
  }
  if (!res.ok) {
    const errs = (json as { errors?: { description?: string }[] } | null)?.errors;
    console.error('[asaas]', method, path, res.status, text.slice(0, 500));
    throw new AsaasError(errs?.[0]?.description ?? `Erro ao falar com o provedor de pagamento (${res.status}).`);
  }
  return json as T;
}

export type AsaasCustomer = { id: string };
export type AsaasSubscription = { id: string };
export type AsaasPayment = { id: string; invoiceUrl?: string; status?: string };

export const createCustomer = (d: { name: string; cpfCnpj: string; email: string; externalReference: string }) =>
  call<AsaasCustomer>('POST', '/customers', d);

export const createSubscription = (d: {
  customer: string;
  value: number;
  nextDueDate: string;
  description: string;
  externalReference: string;
  cycle: Cycle;
}) => call<AsaasSubscription>('POST', '/subscriptions', { ...d, billingType: 'UNDEFINED', cycle: d.cycle === 'yearly' ? 'YEARLY' : 'MONTHLY' });

export const updateSubscription = (id: string, d: { value: number; description: string }) =>
  call<AsaasSubscription>('PUT', `/subscriptions/${encodeURIComponent(id)}`, { ...d, updatePendingPayments: true });

export const deleteSubscription = (id: string) => call<unknown>('DELETE', `/subscriptions/${encodeURIComponent(id)}`);

export const listSubscriptionPayments = (id: string) =>
  call<{ data: AsaasPayment[] }>('GET', `/subscriptions/${encodeURIComponent(id)}/payments`);

// Cobrança avulsa (usada na diferença proporcional de um upgrade de plano).
export const createPayment = (d: {
  customer: string;
  value: number;
  dueDate: string;
  description: string;
  externalReference: string;
}) => call<AsaasPayment>('POST', '/payments', { ...d, billingType: 'UNDEFINED' });
