'use server';

import { revalidatePath } from 'next/cache';
import { requireAdminContext } from '@/lib/auth/require-admin';
import { createAdminClient } from '@/lib/supabase/admin';
import { onlyDigits, isValidCnpj } from '@/lib/utils/cnpj';
import { prorate } from '@/lib/billing/proration';
import { planPriceCents, toCycle, type Cycle } from '@/lib/billing/cycle';
import {
  AsaasError, asaasConfigured, createCustomer, createPayment, createSubscription, deleteSubscription,
  listSubscriptionPayments, updateSubscription,
} from '@/lib/billing/asaas';

export type CheckoutResult = { url?: string; message?: string; error?: string };

const localDate = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
const today = () => localDate(new Date());

// Assinar um plano (ou trocar de plano / de mensal para anual). Devolve o link da fatura do Asaas,
// onde a pessoa escolhe Pix, boleto ou cartão.
export async function startCheckout(planKey: string, chosenCycle: Cycle = 'monthly'): Promise<CheckoutResult> {
  let ctx;
  try {
    ctx = await requireAdminContext();
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Não autorizado.' };
  }
  if (!asaasConfigured()) return { error: 'O pagamento online ainda não está disponível. Fale com o suporte para contratar.' };

  const admin = createAdminClient();
  const orgId = ctx.organizationId;
  const cycle = toCycle(chosenCycle);

  const [{ data: plan }, { data: sub }, { data: settings }, userRes] = await Promise.all([
    admin.from('plans').select('key, name, price_cents, price_yearly_cents, is_public, active').eq('key', planKey).maybeSingle(),
    admin.from('subscriptions').select('*').eq('organization_id', orgId).maybeSingle(),
    admin.from('organization_settings').select('company_name, cnpj').eq('organization_id', orgId).maybeSingle(),
    ctx.supabase.auth.getUser(),
  ]);

  if (!plan || !plan.active || !plan.is_public) return { error: 'Plano indisponível.' };
  const newCents = planPriceCents(plan, cycle);
  if (!newCents) return { error: 'Plano indisponível.' };
  if (!sub) return { error: 'Assinatura não encontrada. Fale com o suporte.' };
  if (sub.status === 'courtesy') return { error: 'Sua instituição está em cortesia. Não é preciso contratar.' };

  const value = newCents / 100;
  const description = `Peo Projetos — plano ${plan.name}`;
  const now = () => new Date().toISOString();

  try {
    // Já assinante ativo.
    if (sub.status === 'active' && sub.asaas_subscription_id) {
      const currentCycle = toCycle(sub.billing_cycle);
      const { data: current } = await admin.from('plans').select('name, price_cents, price_yearly_cents').eq('key', sub.plan_key).maybeSingle();
      // O valor que a instituição contratou vale mais que o preço atual da tabela.
      const contracted: number = sub.price_cents ?? (current ? planPriceCents(current, currentCycle) : null) ?? 0;
      const scheduledCycle = sub.pending_cycle ? toCycle(sub.pending_cycle) : currentCycle;

      // Troca mensal <-> anual: nova assinatura no Asaas, com a primeira cobrança só na próxima renovação.
      // Cria a nova e grava antes de apagar a antiga, para o aviso de exclusão não cancelar ninguém.
      const replace = async (cents: number, newCycle: Cycle, planName: string, pending: Record<string, unknown>) => {
        const oldId = sub.asaas_subscription_id as string;
        const periodEnd = sub.current_period_end ? new Date(sub.current_period_end) : null;
        const created = await createSubscription({
          customer: sub.asaas_customer_id as string,
          value: cents / 100,
          cycle: newCycle,
          nextDueDate: periodEnd && periodEnd > new Date() ? localDate(periodEnd) : today(),
          description: `Peo Projetos — plano ${planName}`,
          externalReference: orgId,
        });
        const { error } = await admin
          .from('subscriptions')
          .update({ ...pending, asaas_subscription_id: created.id, updated_at: now() })
          .eq('organization_id', orgId);
        if (error) {
          await deleteSubscription(created.id);
          throw new Error(error.message);
        }
        await deleteSubscription(oldId);
      };
      const noPending = { pending_plan_key: null, pending_cycle: null, pending_price_cents: null };

      if (plan.key === sub.plan_key && cycle === currentCycle) {
        if (!sub.pending_plan_key) return { error: 'Este já é o seu plano atual.' };
        // Voltar ao que já tem cancela a troca agendada.
        const name = current?.name ?? plan.name;
        if (scheduledCycle !== currentCycle) {
          await replace(contracted, currentCycle, name, noPending);
        } else {
          await updateSubscription(sub.asaas_subscription_id, { value: contracted / 100, description: `Peo Projetos — plano ${name}` });
          await admin.from('subscriptions').update({ ...noPending, updated_at: now() }).eq('organization_id', orgId);
        }
        revalidatePath('/configuracoes');
        return { message: `A troca agendada foi cancelada. Você continua no plano ${plan.name}.` };
      }

      if (!sub.asaas_customer_id) return { error: 'Cadastro de cobrança incompleto. Fale com o suporte.' };
      const higherPlan = plan.price_cents > (current?.price_cents ?? 0);

      if (higherPlan && cycle !== currentCycle) {
        return { error: 'Para liberar um plano maior agora, troque primeiro mantendo a forma de pagamento atual (mensal ou anual). Depois mude a forma de pagamento.' };
      }

      // Upgrade: cobra a diferença proporcional agora.
      if (higherPlan && newCents > contracted) {
        if (scheduledCycle !== currentCycle) return { error: 'Há uma troca agendada. Cancele a troca antes de mudar para um plano maior.' };
        const { amountCents, remainingDays, periodDays } = prorate(contracted, newCents, sub.current_period_end, new Date(), cycle === 'yearly' ? 12 : 1);
        const payment = await createPayment({
          customer: sub.asaas_customer_id,
          value: amountCents / 100,
          dueDate: today(),
          description: `Peo Projetos — upgrade para ${plan.name} (${remainingDays} de ${periodDays} dias do período)`,
          externalReference: `upgrade:${orgId}:${plan.key}:${cycle}:${newCents}`,
        });
        revalidatePath('/configuracoes');
        if (payment.invoiceUrl) return { url: payment.invoiceUrl };
        return { message: `Cobrança da diferença (R$ ${(amountCents / 100).toFixed(2).replace('.', ',')}) enviada ao seu e-mail. O plano ${plan.name} é liberado quando o pagamento for confirmado.` };
      }

      // Plano menor ou troca de mensal/anual: vale na próxima renovação.
      const pending = { pending_plan_key: plan.key, pending_cycle: cycle, pending_price_cents: newCents };
      if (cycle !== scheduledCycle) {
        await replace(newCents, cycle, plan.name, pending);
      } else {
        await updateSubscription(sub.asaas_subscription_id, { value, description });
        await admin.from('subscriptions').update({ ...pending, updated_at: now() }).eq('organization_id', orgId);
      }
      revalidatePath('/configuracoes');
      return { message: `Troca para ${plan.name} (${cycle === 'yearly' ? 'anual' : 'mensal'}) agendada. Nada muda até o fim do período já pago.` };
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

    // Quem assina durante o teste só é cobrado quando o teste acaba.
    const trialEnd = sub.status === 'trialing' && sub.trial_ends_at && new Date(sub.trial_ends_at) > new Date() ? new Date(sub.trial_ends_at) : null;

    const created = await createSubscription({
      customer: customerId,
      value,
      cycle,
      nextDueDate: trialEnd ? localDate(trialEnd) : today(),
      description,
      externalReference: orgId,
    });
    const payments = await listSubscriptionPayments(created.id);
    const invoiceUrl = payments.data?.[0]?.invoiceUrl ?? null;

    await admin
      .from('subscriptions')
      .update({ asaas_subscription_id: created.id, pending_plan_key: plan.key, pending_cycle: cycle, pending_price_cents: newCents, asaas_last_invoice_url: invoiceUrl, updated_at: now() })
      .eq('organization_id', orgId);

    // Encerra uma assinatura parada (tentativa anterior ou cancelada) só depois de gravar a nova.
    if (sub.asaas_subscription_id) {
      try { await deleteSubscription(sub.asaas_subscription_id); } catch { /* já inexistente */ }
    }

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
  await admin.from('subscriptions').update({ status: 'canceled', pending_plan_key: null, pending_cycle: null, pending_price_cents: null, updated_at: new Date().toISOString() }).eq('organization_id', ctx.organizationId);
  revalidatePath('/configuracoes');
  return { message: 'Assinatura cancelada. O acesso completo continua até o fim do período já pago.' };
}
