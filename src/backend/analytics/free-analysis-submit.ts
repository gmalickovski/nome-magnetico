import { posthogEventUuid, sanitizeDistinctId, uuidV5 } from './posthog-server';

/**
 * DEV-383: o lead da análise grátis sempre vira um `analise_gratis_submit` no PostHog,
 * um evento por linha de `free_analyses_leads`.
 *
 * - Com consentimento total, o navegador manda o `distinct_id` do SDK e o evento entra
 *   na jornada da pessoa (como na DEV-289).
 * - Sem consentimento, o evento sai com um id anônimo derivado só do id do lead:
 *   nada de cookie, e-mail ou IP; sem perfil de pessoa e sem GeoIP. Serve apenas
 *   para contar o lead, como o `$pageview` em memória que o SDK já envia sem aceite.
 */
export type FreeAnalysisSubmitInput = {
  leadId: string | number;
  consentedDistinctId?: string | null;
  properties: Record<string, string | number | boolean | null>;
};

export type FreeAnalysisSubmitEvent = {
  distinctId: string;
  event: 'analise_gratis_submit';
  uuid: string;
  properties: Record<string, string | number | boolean | null>;
};

const ANON_PREFIX = 'analise-gratis-anon:';

export function anonymousLeadDistinctId(leadId: string | number): string {
  return uuidV5(`${ANON_PREFIX}${leadId}`);
}

export function buildFreeAnalysisSubmitEvent(input: FreeAnalysisSubmitInput): FreeAnalysisSubmitEvent {
  const consented = sanitizeDistinctId(input.consentedDistinctId);
  const leadId = String(input.leadId);
  const base = {
    ...input.properties,
    $process_person_profile: false,
    analytics_consent: Boolean(consented),
  };

  return {
    distinctId: consented ?? anonymousLeadDistinctId(leadId),
    event: 'analise_gratis_submit',
    uuid: posthogEventUuid('analise_gratis_submit', leadId),
    properties: consented ? base : { ...base, $geoip_disable: true },
  };
}
