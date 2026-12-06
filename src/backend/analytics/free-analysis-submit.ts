import { randomUUID } from 'node:crypto';
import { posthogEventUuid, sanitizeDistinctId } from './posthog-server';

/**
 * DEV-383: o lead da análise grátis sempre vira um `analise_gratis_submit` no PostHog,
 * um evento por linha de `free_analyses_leads`.
 *
 * - Com consentimento total, o navegador manda o `distinct_id` do SDK e o evento entra
 *   na jornada da pessoa (como na DEV-289), com todas as propriedades.
 * - Sem consentimento, o evento leva apenas dimensões fixas para a contagem diária,
 *   com identificador aleatório, sem perfil de pessoa, GeoIP ou horário individual.
 */
export type FreeAnalysisSubmitInput = {
  leadId: string | number;
  consentedDistinctId?: string | null;
  properties: Record<string, string | number | boolean | null>;
  now?: Date;
};

export type FreeAnalysisSubmitEvent = {
  distinctId: string;
  event: 'analise_gratis_submit';
  uuid?: string;
  timestamp?: Date;
  properties: Record<string, string | number | boolean | null>;
};

const SAO_PAULO_OFFSET_HOURS = 3;

/** Meio-dia (São Paulo) do dia do envio: conta no dia certo sem revelar o horário. */
export function dayBucket(now: Date): Date {
  const local = new Date(now.getTime() - SAO_PAULO_OFFSET_HOURS * 3600_000);
  return new Date(
    Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), 12 + SAO_PAULO_OFFSET_HOURS),
  );
}

export function buildFreeAnalysisSubmitEvent(input: FreeAnalysisSubmitInput): FreeAnalysisSubmitEvent {
  const consented = sanitizeDistinctId(input.consentedDistinctId);

  if (consented) {
    return {
      distinctId: consented,
      event: 'analise_gratis_submit',
      uuid: posthogEventUuid('analise_gratis_submit', String(input.leadId)),
      properties: {
        ...input.properties,
        $process_person_profile: false,
        analytics_consent: true,
      },
    };
  }

  return {
    distinctId: randomUUID(),
    event: 'analise_gratis_submit',
    timestamp: dayBucket(input.now ?? new Date()),
    properties: {
      product_type: 'analise_gratuita',
      source: 'server_teste_bloqueio',
      $process_person_profile: false,
      $geoip_disable: true,
      analytics_consent: false,
    },
  };
}
