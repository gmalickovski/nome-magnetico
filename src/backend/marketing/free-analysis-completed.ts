import { buildFreeAnalysisMarketingPayload } from '../notifications/free-analysis-payload';
import { notify } from '../notifications/notify';
import { captureFluxoException } from '../../sentry/fluxo';
import { EMAIL_CAMPAIGN_FREE_ANALYSIS, withEmailUtm } from '../../utils/utm';

export interface FreeAnalysisMarketingNotifyInput {
  email: string;
  nomeCompleto: string;
  analiseId: string;
  score: number;
  potencial?: number | null;
  concluidaEm: Date | string;
  optIn: boolean;
  optInEm?: Date | string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  analysisUrl: string;
  offerUrl: string;
  checkoutUrl: string;
}

/** Só libera marketing com aceite booleano explícito. O PDF segue no fluxo transacional. */
export function resolvePublicFreeAnalysisMarketingConsent(
  optInField: unknown,
  acceptedAt = new Date(),
): { send: true; optIn: true; optInEm: string } | { send: false; optIn: false; optInEm: null } {
  if (optInField === true && Number.isFinite(acceptedAt.getTime())) {
    return { send: true, optIn: true, optInEm: acceptedAt.toISOString() };
  }
  return { send: false, optIn: false, optInEm: null };
}

const PUBLIC_FREE_ANALYSIS_CONSENT_VERSION = 'analise-gratuita-email-v1';

export function buildPublicFreeAnalysisMarketingRecord(
  consent: ReturnType<typeof resolvePublicFreeAnalysisMarketingConsent>,
  marketingEmail: string,
  attribution: { utm_source: string | null; utm_medium: string | null; utm_campaign: string | null },
) {
  return {
    opt_in: consent.optIn,
    opt_in_email: consent.send ? marketingEmail : null,
    opt_in_data: consent.optInEm,
    opt_in_origem: 'analise_gratuita_publica',
    opt_in_versao: PUBLIC_FREE_ANALYSIS_CONSENT_VERSION,
    ...attribution,
  };
}

export function buildDefaultFreeAnalysisMarketingUrls(
  appUrl: string,
  analiseId: string,
  options?: { downloadPath?: string },
): { analysisUrl: string; offerUrl: string; checkoutUrl: string } {
  const base = appUrl.replace(/\/+$/, '');
  const analysisPath = options?.downloadPath ?? `/app/resultado/${analiseId}`;
  return {
    analysisUrl: withEmailUtm(`${base}${analysisPath}`, EMAIL_CAMPAIGN_FREE_ANALYSIS),
    offerUrl: withEmailUtm(`${base}/nome-social`, EMAIL_CAMPAIGN_FREE_ANALYSIS),
    checkoutUrl: withEmailUtm(
      `${base}/auth/cadastro?produto=nome_social`,
      EMAIL_CAMPAIGN_FREE_ANALYSIS,
    ),
  };
}

export async function sendFreeAnalysisMarketingEvent(
  input: FreeAnalysisMarketingNotifyInput,
): Promise<void> {
  const email = input.email.trim();
  if (!email || !Number.isFinite(input.score)) {
    console.warn('[marketing] análise grátis sem e-mail ou score — evento ignorado');
    return;
  }

  const payload = buildFreeAnalysisMarketingPayload({
    email,
    nomeCompleto: input.nomeCompleto,
    concluidaEm: input.concluidaEm,
    analiseId: input.analiseId,
    score: input.score,
    potencial: input.potencial,
    optIn: input.optIn,
    optInEm: input.optInEm,
    utmSource: input.utmSource,
    utmMedium: input.utmMedium,
    utmCampaign: input.utmCampaign,
    analysisUrl: input.analysisUrl,
    offerUrl: input.offerUrl,
    checkoutUrl: input.checkoutUrl,
  });

  // Sem prova válida, não emitir campanha nem pedido de permissão. PDF é independente.
  if (!payload.opt_in || !payload.opt_in_data) return;

  await notify('marketing.free_analysis_completed', {
    email: payload.email,
    nome: payload.nome,
    sobrenome: payload.sobrenome,
    analise_data: payload.analise_data,
    analise_id: payload.analise_id,
    score: payload.score,
    potencial: payload.potencial,
    origem: payload.origem,
    opt_in: payload.opt_in,
    opt_in_data: payload.opt_in_data,
    utm_source: payload.utm_source,
    utm_medium: payload.utm_medium,
    utm_campaign: payload.utm_campaign,
    analysisUrl: payload.analysisUrl,
    offerUrl: payload.offerUrl,
    checkoutUrl: payload.checkoutUrl,
  });
}

export type FreeAnalysisMarketingSender = (
  input: FreeAnalysisMarketingNotifyInput,
) => Promise<void>;

/** Fire-and-forget com captura no Sentry (fluxo `leads`). */
export function createFireFreeAnalysisMarketingEvent(
  sender: FreeAnalysisMarketingSender = sendFreeAnalysisMarketingEvent,
): (input: FreeAnalysisMarketingNotifyInput) => void {
  return (input) => {
    void sender(input).catch((err) => {
      console.error('[marketing] falha ao notificar análise grátis:', err);
      captureFluxoException('leads', err);
    });
  };
}

export const fireFreeAnalysisMarketingEvent = createFireFreeAnalysisMarketingEvent();
