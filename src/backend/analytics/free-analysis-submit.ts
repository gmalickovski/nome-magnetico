import { captureServerEvent, posthogEventUuid } from './posthog-server';

type FreeAnalysisSubmitInput = {
  leadId: string | number;
  consentedDistinctId?: string | null;
  properties: Record<string, string | number | boolean | null>;
};

export async function captureFreeAnalysisSubmit(input: FreeAnalysisSubmitInput): Promise<void> {
  if (!input.consentedDistinctId) return;
  await captureServerEvent({
    distinctId: input.consentedDistinctId,
    event: 'analise_gratis_submit',
    uuid: posthogEventUuid('analise_gratis_submit', String(input.leadId)),
    properties: { ...input.properties, $process_person_profile: false, analytics_consent: true },
  });
}
