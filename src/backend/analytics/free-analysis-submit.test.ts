import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildFreeAnalysisSubmitEvent, dayBucket } from './free-analysis-submit';
import { posthogEventUuid } from './posthog-server';

const props = {
  product_type: 'analise_gratuita',
  analise_id: 42,
  score: 72,
  score_v3: 72,
  nivel: 'bom',
  potencial_max: 91,
  marca_da_data_count: 1,
  opt_in: false,
  utm_source: 'meta',
  utm_medium: 'cpc',
  utm_campaign: 'lancamento',
  source: 'server_teste_bloqueio',
};
const consented = '019af9f2-48f0-7a88-9a68-3c0202feb366';

describe('analise_gratis_submit do servidor (DEV-383)', () => {
  it('com consentimento usa o distinct_id do navegador e mantém a jornada', () => {
    const ev = buildFreeAnalysisSubmitEvent({ leadId: 42, consentedDistinctId: consented, properties: props });
    assert.equal(ev.distinctId, consented);
    assert.equal(ev.event, 'analise_gratis_submit');
    assert.equal(ev.uuid, posthogEventUuid('analise_gratis_submit', '42'));
    assert.equal(ev.timestamp, undefined);
    assert.equal(ev.properties.analytics_consent, true);
    assert.equal(ev.properties.$process_person_profile, false);
    assert.equal(ev.properties.analise_id, 42);
    assert.equal(ev.properties.$geoip_disable, undefined);
  });

  it('sem consentimento envia um evento anônimo que não cruza com o lead', () => {
    for (const missing of [undefined, null, '', '   ']) {
      const now = new Date('2026-12-05T02:30:00Z'); // 04/12 23:30 em São Paulo
      const ev = buildFreeAnalysisSubmitEvent({ leadId: 42, consentedDistinctId: missing, properties: props, now });
      assert.notEqual(ev.distinctId, consented);
      assert.match(ev.distinctId, /^[0-9a-f-]{36}$/);
      assert.equal(ev.uuid, undefined);
      assert.equal(ev.timestamp?.toISOString(), '2026-12-04T15:00:00.000Z');
      assert.deepEqual(ev.properties, {
        product_type: 'analise_gratuita',
        nivel: 'bom',
        opt_in: false,
        utm_source: 'meta',
        utm_medium: 'cpc',
        utm_campaign: 'lancamento',
        source: 'server_teste_bloqueio',
        $process_person_profile: false,
        $geoip_disable: true,
        analytics_consent: false,
      });
    }
  });

  it('o id anônimo muda a cada envio, mesmo para o mesmo lead', () => {
    const a = buildFreeAnalysisSubmitEvent({ leadId: 7, properties: props });
    const b = buildFreeAnalysisSubmitEvent({ leadId: 7, properties: props });
    assert.notEqual(a.distinctId, b.distinctId);
  });

  it('agrupa no dia de São Paulo', () => {
    assert.equal(dayBucket(new Date('2026-12-05T03:00:00Z')).toISOString(), '2026-12-05T15:00:00.000Z');
    assert.equal(dayBucket(new Date('2026-12-05T02:59:59Z')).toISOString(), '2026-12-04T15:00:00.000Z');
  });
});
