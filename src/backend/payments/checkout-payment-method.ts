/**
 * DEV-356: método real de um Checkout pago.
 *
 * O Pix pago com o cliente ainda na página chega como `checkout.session.completed`
 * já com `payment_status=paid`, sem `async_payment_succeeded`. Nessa sessão
 * `payment_method_types` lista cartão e Pix, então o tipo usado vem do PaymentIntent.
 */
type PaidCheckoutSession = {
  payment_intent?: string | { id: string } | null;
  payment_method_types?: string[] | null;
};

type RetrievePaymentIntent = (
  id: string,
) => Promise<{ payment_method?: string | { type?: string | null } | null }>;

type CheckoutMethod = 'card' | 'pix';

export async function resolvePaidCheckoutMethods(
  session: PaidCheckoutSession,
  retrieve: RetrievePaymentIntent,
): Promise<{ analyticsMethod: CheckoutMethod; confirmedMethod: CheckoutMethod | null }> {
  const fallback = { analyticsMethod: 'card', confirmedMethod: null } as const;
  const types = session.payment_method_types;
  if (!types?.includes('pix')) {
    return types?.length === 1 && types[0] === 'card'
      ? { analyticsMethod: 'card', confirmedMethod: 'card' }
      : fallback;
  }
  const intentId = typeof session.payment_intent === 'string'
    ? session.payment_intent
    : session.payment_intent?.id;
  if (!intentId) return fallback;
  try {
    const intent = await retrieve(intentId);
    const method = intent.payment_method;
    const type = typeof method === 'object' ? method?.type : null;
    return type === 'pix' || type === 'card'
      ? { analyticsMethod: type, confirmedMethod: type }
      : fallback;
  } catch {
    console.warn('[stripe-webhook] Método de pagamento indisponível; mantendo cartão');
    return fallback;
  }
}

export async function resolvePaidCheckoutMethod(
  session: PaidCheckoutSession,
  retrieve: RetrievePaymentIntent,
): Promise<CheckoutMethod> {
  return (await resolvePaidCheckoutMethods(session, retrieve)).analyticsMethod;
}
