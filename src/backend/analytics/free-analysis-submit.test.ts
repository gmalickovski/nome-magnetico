import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { anonymousLeadDistinctId, buildFreeAnalysisSubmitEvent } from './free-analysis-submit';
import { posthogEventUuid } from './posthog-server';

const props = { product_type: 'analise_gratuita', score: 72, utm_source: 'meta' };
const consented = '019af9f2-48f0-7a88-9a68-3c0202feb366';

describe('analise_gratis_submit do servidor (DEV-383)', () => {
  it('com consentimento usa o distinct_id do navegador e mantém a jornada', () => {
    const ev = buildFreeAnalysisSubmitEvent({ leadId: 42, consentedDistinctId: consented, properties: props });
    assert.equal(ev.distinctId, consented);
    assert.equal(ev.event, 'analise_gratis_submit');
    assert.equal(ev.uuid, posthogEventUuid('analise_gratis_submit', '42'));
    assert.equal(ev.properties.analytics_consent, true);
    assert.equal(ev.properties.$process_person_profile, false);
    assert.equal(ev.properties.$geoip_disable, undefined);
    assert.equal(ev.properties.utm_source, 'meta');
  });

  it('sem consentimento ainda envia, com id anônimo do lead, sem perfil e sem GeoIP', () => {
    for (const missing of [undefined, null, '', '   ']) {
      const ev = buildFreeAnalysisSubmitEvent({ leadId: 42, consentedDistinctId: missing, properties: props });
      assert.equal(ev.distinctId, anonymousLeadDistinctId(42));
      assert.equal(ev.uuid, posthogEventUuid('analise_gratis_submit', '42'));
      assert.equal(ev.properties.analytics_consent, false);
      assert.equal(ev.properties.$process_person_profile, false);
      assert.equal(ev.properties.$geoip_disable, true);
    }
  });

  it('o id anônimo é estável por lead, diferente entre leads e não carrega e-mail', () => {
    assert.equal(anonymousLeadDistinctId(7), anonymousLeadDistinctId('7'));
    assert.notEqual(anonymousLeadDistinctId(7), anonymousLeadDistinctId(8));
    assert.match(anonymousLeadDistinctId(7), /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});
