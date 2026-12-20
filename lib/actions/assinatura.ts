'use server';

import { revalidatePath } from 'next/cache';
import { requireAdminContext } from '@/lib/auth/require-admin';
import { createAdminClient } from '@/lib/supabase/admin';
import { onlyDigits, isValidCnpj } from '@/lib/utils/cnpj';
import {
  AsaasError, asaasConfigured, createCustomer, createSubscription, deleteSubscription,
  listSubscriptionPayments, updateSubscription,
} from '@/lib/billing/asaas';

export type CheckoutResult = { url?: string; message?: string; error?: string };

const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

// Assinar um plano (ou trocar de plano). Devolve o link da fatura do Asaas, onde a pessoa escolhe Pix, boleto ou cartão.
export async function startCheckout(planKey: string): Promise<CheckoutResult> {
  let ctx;
  try {
    ctx = await requireAdminContext();
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Não autorizado.' };
  }
  if (!asaasConfigured()) return { error: 'O pagamento online ainda não está disponível. Fale com o suporte para contratar.' };

  const admin = createAdminClient();
  const orgId = ctx.organizationId;

  const [{ data: plan }, { data: sub }, { data: settings }, userRes] = await Promise.all([
    admin.from('plans').select('key, name, price_cents, is_public, active').eq('key', planKey).maybeSingle(),
    admin.from('subscriptions').select('*').eq('organization_id', orgId).maybeSingle(),
    admin.from('organization_settings').select('company_name, cnpj').eq('organization_id', orgId).maybeSingle(),
    ctx.supabase.auth.getUser(),
  ]);

  if (!plan || !plan.active || !plan.is_public || plan.price_cents <= 0) return { error: 'Plano indisponível.' };
  if (!sub) return { error: 'Assinatura não encontrada. Fale com o suporte.' };
  if (sub.status === 'courtesy') return { error: 'Sua instituição está em cortesia. Não é preciso contratar.' };
  if (sub.status === 'active' && sub.plan_key === plan.key) return { error: 'Este já é o seu plano atual.' };

  const value = plan.price_cents / 100;
  const description = `Peo Projetos — plano ${plan.name}`;

  try {
    // Já assinante ativo: só muda o valor da cobrança recorrente e o plano.
    if (sub.status === 'active' && sub.asaas_subscription_id) {
      await updateSubscription(sub.asaas_subscription_id, { value, description });
      await admin.from('subscriptions').update({ plan_key: plan.key, pending_plan_key: null, updated_at: new Date().toISOString() }).eq('organization_id', orgId);
      revalidatePath('/configuracoes');
      return { message: `Plano alterado para ${plan.name}. O novo valor vale a partir da próxima cobrança.` };
    }

    // Primeira contratação (ou reativação): cliente + assinatura no Asaas.
    const cnpj = onlyDigits(settings?.cnpj ?? '');
    if (!isValidCnpj(cnpj)) return { error: 'Preencha um CNPJ válido em Configurações > Dados da instituição antes de contratar.' };
    const email = userRes.data.user?.email;
    if (!email) return { error: 'Não foi possível identificar seu e-mail.' };

    let customerId = sub.asaas_customer_id as string | null;
    if (!customerId) {
      customerId = (await createCustomer({ name: settings?.company_name ?? 'Instituição', cpfCnpj: cnpj, email, externalReference: orgId })).id;
      await admin.from('subscriptions').update({ asaas_customer_id: customerId }).eq('organization_id', orgId);
    }

    // Se já havia uma assinatura parada no Asaas (tentativa anterior ou cancelada), encerra para não cobrar em duplicidade.
    if (sub.asaas_subscription_id) {
      try { await deleteSubscription(sub.asaas_subscription_id); } catch { /* já inexistente */ }
    }

    const created = await createSubscription({
      customer: customerId,
      value,
      nextDueDate: today(),
      description,
      externalReference: orgId,
    });
    const payments = await listSubscriptionPayments(created.id);
    const invoiceUrl = payments.data?.[0]?.invoiceUrl ?? null;

    await admin
      .from('subscriptions')
      .update({ asaas_subscription_id: created.id, pending_plan_key: plan.key, asaas_last_invoice_url: invoiceUrl, updated_at: new Date().toISOString() })
      .eq('organization_id', orgId);

    revalidatePath('/configuracoes');
    if (!invoiceUrl) return { message: 'Assinatura criada. A fatura será enviada ao seu e-mail.' };
    return { url: invoiceUrl };
  } catch (e) {
    return { error: e instanceof AsaasError ? e.message : 'Não foi possível iniciar o pagamento. Tente novamente.' };
  }
}

export async function cancelSubscriptionAction(): Promise<CheckoutResult> {
  let ctx;
  try {
    ctx = await requireAdminContext();
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Não autorizado.' };
  }
  const admin = createAdminClient();
  const { data: sub } = await admin.from('subscriptions').select('*').eq('organization_id', ctx.organizationId).maybeSingle();
  if (!sub || sub.status === 'courtesy') return { error: 'Não há assinatura paga para cancelar.' };
  try {
    if (sub.asaas_subscription_id) await deleteSubscription(sub.asaas_subscription_id);
  } catch (e) {
    return { error: e instanceof AsaasError ? e.message : 'Não foi possível cancelar agora. Tente novamente.' };
  }
  await admin.from('subscriptions').update({ status: 'canceled', pending_plan_key: null, updated_at: new Date().toISOString() }).eq('organization_id', ctx.organizationId);
  revalidatePath('/configuracoes');
  return { message: 'Assinatura cancelada. O acesso completo continua até o fim do período já pago.' };
}
