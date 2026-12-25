import { LEGACY_REFUND_REVIEW } from '../../shared/refund-response';
import { reportRouteError } from '../../sentry/fluxo';
import type { APIRoute } from 'astro';
import { z } from 'zod';
import {
  getRefundableSubscriptions,
  refundSubscription,
} from '../../backend/db/subscriptions';
import { createRefund, PRODUCT_NAMES } from '../../backend/payments/stripe';
import { getProfile } from '../../backend/db/users';
import { notify, publishAccessAttributes } from '../../backend/notifications/notify';
import { shouldNotifyAdminSlackForProvider } from '../../backend/payments/admin-slack';
import type { ProductType } from '../../backend/payments/stripe';
import { formatBRLFromCents } from '../../backend/money/format-brl-cents';
import { invalidateUserSubscriptionsCache } from '../../backend/cache/memo';

const schema = z.object({
  subscriptionId: z.string().uuid(),
  reason: z.string().max(500).optional(),
});

export const POST: APIRoute = async ({ request, locals }) => {
  const user = locals.user;

  if (!user) {
    return new Response(JSON.stringify({ error: 'Não autenticado' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Validação do payload
  let body: z.infer<typeof schema>;
  try {
    body = schema.parse(await request.json());
  } catch {
    return new Response(JSON.stringify({ error: 'Dados inválidos' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Buscar subscriptions elegíveis e verificar que a solicitada pertence ao usuário
  const refundable = await getRefundableSubscriptions(user.id);
  const subscription = refundable.find(s => s.id === body.subscriptionId);

  if (!subscription) {
    return new Response(
      JSON.stringify({ error: 'Subscription não elegível para reembolso ou não encontrada.' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const stripePurchase = subscription.payment_provider === 'stripe';
  if (stripePurchase && (!subscription.stripe_payment_intent_id || subscription.refund_blocked !== false)) {
    return Response.json({
      error: 'Este pagamento precisa de revisão pelo suporte.',
      code: subscription.refund_blocked === null ? LEGACY_REFUND_REVIEW : undefined,
    }, { status: 409 });
  }
  if (!stripePurchase && (subscription.payment_provider !== 'test' || subscription.stripe_payment_intent_id)) {
    return Response.json({ error: 'Solicite a revisão deste pagamento pelo suporte.' }, { status: 409 });
  }

  // Buscar perfil para notificações
  const profile = await getProfile(user.id);
  // Sempre numérico (centavos) para o template do n8n não receber vazio.
  const amount = subscription.amount_paid ?? 0;
  const amountFormatted = formatBRLFromCents(amount);
  if (profile) {
    await notify('refund.requested', {
      email: profile.email,
      firstName: profile.nome ?? profile.email.split('@')[0],
      userId: user.id,
      subscriptionId: subscription.id,
      productType: subscription.product_type,
      productName: PRODUCT_NAMES[subscription.product_type as ProductType],
      amount,
      amount_formatted: amountFormatted,
      purchasedAt: subscription.starts_at,
      requestedAt: new Date().toISOString(),
      reason: body.reason ?? null,
      paymentProvider: subscription.payment_provider,
      skipAdminSlack: !shouldNotifyAdminSlackForProvider(subscription.payment_provider),
    });
  }

  // Processar reembolso no Stripe (bypass para usuários teste sem payment_intent)
  if (subscription.stripe_payment_intent_id) {
    try {
      const refund = await createRefund(subscription.stripe_payment_intent_id, subscription.id);
      if (refund.status === 'failed' || refund.status === 'canceled') {
        return Response.json({ error: 'O reembolso não foi confirmado. Fale com o suporte. Seu acesso não foi alterado.' }, { status: 409 });
      }
      return Response.json({ success: true, status: 'pending' }, { status: 202 });
    } catch {
      // Provider exceptions can include customer data and the raw request.
      reportRouteError('conta', new Error('stripe_refund_request_failed'), { rota: 'request-refund' });
      return new Response(
        JSON.stringify({ error: 'Não foi possível verificar o pedido no Stripe. Consulte o suporte antes de repetir.' }),
        { status: 500, headers: { 'Content-Type': 'application/json' } }
      );
    }
  }

  // A compra fictícia não tem provedor financeiro para reconciliar.
  try {
    const changed = await refundSubscription(subscription.id, null, body.reason);
    if (!changed) return Response.json({ success: true, status: 'confirmed' });
    invalidateUserSubscriptionsCache(subscription.user_id);
  } catch (err) {
    console.error('[request-refund] Erro ao deativar subscription:', err);
    reportRouteError('conta', err, { rota: 'request-refund' });
    return new Response(
      JSON.stringify({ error: 'Falha ao atualizar o acesso de teste. Contate o suporte.' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }

  // Notificar usuário via n8n
  if (profile) {
    await notify('payment.refunded', {
      email: profile.email,
      firstName: profile.nome ?? profile.email.split('@')[0],
      userId: user.id,
      productType: subscription.product_type,
      productName: PRODUCT_NAMES[subscription.product_type as ProductType],
      amount,
      amount_formatted: amountFormatted,
      skipAdminSlack: !shouldNotifyAdminSlackForProvider(subscription.payment_provider),
    });
  }

  try {
    await publishAccessAttributes({
      event: 'marketing.access_refunded',
      origem: 'reembolso',
      userId: user.id,
      productType: subscription.product_type,
      subscription,
    });
  } catch (err) {
    console.error('[request-refund] Falha ao enviar atributos de acesso:', err);
  }

  return new Response(JSON.stringify({ success: true, status: 'confirmed' }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};
