/**
 * Sistema de notificações via n8n.
 * NUNCA enviar email diretamente — sempre via este módulo.
 *
 * Roteamento:
 *   marketing.* → N8N_WEBHOOK_MARKETING
 *   demais eventos (incluindo access.lifecycle) → N8N_WEBHOOK_TRANSACIONAL
 *
 * Erros do sistema → tabela Supabase `error_logs` via error-logger.ts
 */

import { captureFluxoException, type Fluxo } from '../../sentry/fluxo';
import { getAccessAttributesSnapshot } from '../db/access-attributes';
import { readServerEnv } from '../env/runtime';
import {
  type AccessAttributesPayload,
  type AccessAttributeOrigin,
} from './access-attributes-payload';
import { accountCreatedLead, accessLead, shouldPublishAccessLead, type LeadEvent } from './lead-events';
import { enrichNotificationPayload } from './enrich-payload';
import { getPublicBaseUrl } from '../../utils/public-url';
import { optInDataIso } from './free-analysis-payload';

type NotificationEvent =
  | 'user.welcome'
  | 'user.password_reset'
  | 'user.analysis_complete'
  | 'marketing.free_analysis_completed'
  | 'payment.confirmed'
  | 'payment.failed'
  | 'payment.chargeback'
  | 'cart.abandoned'
  | 'subscription.expiring_soon'
  | 'subscription.expired'
  | 'access.lifecycle'
  | 'admin.new_user'
  | 'admin.new_payment'
  | 'payment.refunded'
  | 'refund.requested'
  | 'free_analysis.requested'
;

type MarketingEvent = 'marketing.free_analysis_completed';
type ReportableEvent = NotificationEvent | MarketingEvent | LeadEvent['event'];

interface NotificationPayload {
  email?: string;
  firstName?: string;
  lastName?: string;
  accessUrl?: string;
  resetUrl?: string;
  analysisId?: string;
  analysisUrl?: string;
  amount?: number;
  /** Valor BRL já formatado (centavos → moeda). Preenchido por enrichNotificationPayload. */
  amount_formatted?: string;
  productName?: string;
  daysLeft?: number;
  renewUrl?: string;
  userId?: string;
  productType?: string;
  downloadUrl?: string;
  /** Quando true, fluxos n8n não devem postar aviso admin no Slack (ex.: provider test). */
  skipAdminSlack?: boolean;
  [key: string]: unknown;
}

interface MarketingPayload {
  email: string;
  firstName: string;
  userId: string;
  analysisId: string;
  analysisUrl: string;
  productType: string;
  productName: string;
  offerUrl: string;
  checkoutUrl: string;
  score: number | null;
  nomeCompleto: string;
  bloqueios: number;
  licoesCarmicas: number;
  tendenciasOcultas: number;
  debitosCarmicos: number;
  source: string;
}

/** Opt-in de marketing e avisos de expiração. O payload não vai no evento do Sentry. */
const FLUXO_DO_EVENTO: Partial<Record<ReportableEvent, Fluxo>> = {
  'marketing.free_analysis_completed': 'leads',
  'marketing.account_created': 'leads',
  'marketing.payment_confirmed': 'leads',
  'marketing.access_refunded': 'leads',
  'subscription.expiring_soon': 'notify_expiring',
  'subscription.expired': 'notify_expiring',
  'payment.confirmed': 'notify_transacional',
  'user.analysis_complete': 'notify_transacional',
  'payment.failed': 'notify_transacional',
  'payment.chargeback': 'notify_transacional',
  'cart.abandoned': 'notify_transacional',
};

function reportNotifyFailure(event: ReportableEvent, error: unknown): void {
  const fluxo = FLUXO_DO_EVENTO[event];
  if (!fluxo) return;
  captureFluxoException(fluxo, error);
}

function prepareWebhookPayload(
  payload: NotificationPayload | MarketingPayload | AccessAttributesPayload,
): NotificationPayload | MarketingPayload | AccessAttributesPayload {
  if ('amount' in payload && typeof (payload as NotificationPayload).amount === 'number') {
    return enrichNotificationPayload(payload as NotificationPayload);
  }
  return payload;
}

async function sendToWebhook(
  url: string,
  event: NotificationEvent | MarketingEvent,
  payload: NotificationPayload | MarketingPayload | AccessAttributesPayload,
): Promise<boolean> {
  const secret = readServerEnv('N8N_EVENTS_WEBHOOK_SECRET');
  // Proteção na fronteira do transporte: chamadas diretas também precisam de prova.
  let payloadToSend = prepareWebhookPayload(payload);
  if (event === 'marketing.free_analysis_completed') {
    const candidate = payload as NotificationPayload;
    const consentAt = optInDataIso(candidate.opt_in, candidate.opt_in_data);
    if (!secret || candidate.origem !== 'analise_gratis' || !consentAt) return false;
    payloadToSend = { ...candidate, opt_in: true, opt_in_data: consentAt };
  }

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (secret) {
    headers.Authorization = secret;
  }

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        event,
        payload: payloadToSend,
        timestamp: new Date().toISOString(),
      }),
      ...(event === 'payment.chargeback' ? { signal: AbortSignal.timeout(10_000) } : {}),
    });

    if (!response.ok) {
      const bodySnippet = await response.text().catch(() => '');
      console.error(
        JSON.stringify({
          scope: 'notify',
          event,
          ok: false,
          httpStatus: response.status,
          bodySnippet: bodySnippet.slice(0, 200),
        }),
      );
      reportNotifyFailure(
        event,
        new Error(`notify_http_${response.status}`),
      );
      return false;
    }
    return true;
  } catch (err) {
    console.error(
      JSON.stringify({
        scope: 'notify',
        event,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    reportNotifyFailure(event, err instanceof Error ? err : new Error(`Falha ao enviar evento ${event}`));
    return false;
  }
}

function webhookFor(event: string): { url: string | undefined; envName: string } {
  const isMarketing = event.startsWith('marketing.');
  const envName = isMarketing ? 'N8N_WEBHOOK_MARKETING' : 'N8N_WEBHOOK_TRANSACIONAL';
  return { url: readServerEnv(envName), envName };
}

/**
 * Envia um evento transacional para o n8n (emails de sistema).
 */
/** true só quando o webhook aceitou o evento. Sem URL ou com falha de rede, false. */
export async function notify(
  event: NotificationEvent,
  payload: NotificationPayload
): Promise<boolean> {
  const { url, envName } = webhookFor(event);

  if (!url) {
    console.warn(
      JSON.stringify({
        scope: 'notify',
        event,
        ok: false,
        reason: 'webhook_not_configured',
        envName,
      }),
    );
    return false;
  }

  // DEV-358: origem do ambiente para os links do template (reembolso, suporte, comprar).
  return sendToWebhook(url, event, { baseUrl: getPublicBaseUrl(), ...payload });
}

/**
 * Envia um evento de marketing para o n8n.
 * O n8n normaliza os dados e cria/atualiza o subscriber no MailerLite,
 * que cuida das automações, templates e métricas de email marketing.
 */
export async function notifyMarketing(
  event: MarketingEvent,
  payload: MarketingPayload
): Promise<boolean> {
  const { url } = webhookFor(event);

  if (!url) {
    console.warn('[notifyMarketing] N8N_WEBHOOK_MARKETING não configurado — evento ignorado');
    return false;
  }

  return sendToWebhook(url, event, payload);
}

export type AccessAttributesEvent = 'marketing.payment_confirmed' | 'marketing.access_refunded';

/** Contrato do TESTE v2: mesmo endpoint e header, envelope data só nos três eventos novos.
 * Não usar o transport com payload legado para estes eventos, nem registrar corpo/e-mail em logs.
 */
export async function notifyLeadEvent(envelope: LeadEvent | null): Promise<boolean> {
  if (!envelope) return false;
  const { event } = envelope;
  const { url } = webhookFor(event);
  const secret = readServerEnv('N8N_EVENTS_WEBHOOK_SECRET');
  if (!url || !secret) {
    console.warn(JSON.stringify({ scope: 'notifyLeadEvent', event, reason: 'webhook_not_configured' }));
    return false;
  }
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: secret },
      body: JSON.stringify(envelope),
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) throw new Error(`lead_webhook_http_${response.status}`);
    return true;
  } catch {
    // Não repetir automaticamente uma entrega com resultado incerto.
    console.error(JSON.stringify({ scope: 'notifyLeadEvent', event, reason: 'delivery_failed' }));
    reportNotifyFailure(event, new Error('lead_webhook_delivery_failed'));
    return false;
  }
}

export async function publishAccountCreated(email: string, fullName: string): Promise<boolean> {
  return notifyLeadEvent(accountCreatedLead(email, fullName));
}

export interface PublishAccessAttributesInput {
  event: AccessAttributesEvent;
  origem: AccessAttributeOrigin;
  userId: string;
  productType: string;
  subscription: {
    id: string;
    purchase_kind?: string | null;
    amount_paid?: number | null;
    starts_at: string;
    ends_at: string;
  };
}

/**
 * Consulta o estado atual e envia o estágio do contato. Quem chama envolve em try/catch:
 * falha de leitura ou de rede não pode desfazer o pagamento nem o reembolso.
 */
export async function publishAccessAttributes(input: PublishAccessAttributesInput): Promise<void> {
  const snapshot = await getAccessAttributesSnapshot(input.userId, input.productType);
  if (!snapshot) return;
  if (!shouldPublishAccessLead(input.event, input.subscription.id, snapshot.subscriptions, new Date())) return;
  await notifyLeadEvent(accessLead(input.event, snapshot.email, snapshot.nomeCompleto));
}
