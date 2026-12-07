import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildFreeAnalysisSubmitEvent, captureFreeAnalysisSubmit, dayBucket } from './free-analysis-submit';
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

  it('sem consentimento publica só dimensões fixas de contagem', () => {
    for (const missing of [undefined, null, '', '   ']) {
      const now = new Date('2026-12-05T02:30:00Z'); // 04/12 23:30 em São Paulo
      const ev = buildFreeAnalysisSubmitEvent({ leadId: 42, consentedDistinctId: missing, properties: { ...props, utm_campaign: 'id-unico-42' }, now });
      assert.notEqual(ev.distinctId, consented);
      assert.match(ev.distinctId, /^[0-9a-f-]{36}$/);
      assert.match(ev.uuid ?? '', /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      assert.notEqual(ev.uuid, ev.distinctId);
      assert.equal(ev.timestamp?.toISOString(), '2026-12-04T15:00:00.000Z');
      assert.deepEqual(ev.properties, {
        product_type: 'analise_gratuita',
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
    assert.notEqual(a.uuid, b.uuid);
  });

  it('agrupa no dia de São Paulo', () => {
    assert.equal(dayBucket(new Date('2026-12-05T03:00:00Z')).toISOString(), '2026-12-05T15:00:00.000Z');
    assert.equal(dayBucket(new Date('2026-12-05T02:59:59Z')).toISOString(), '2026-12-04T15:00:00.000Z');
  });
});

it('envia o lote diário mínimo, sem sent_at, e repete o mesmo corpo após falha transitória', async t => {
  const oldKey = process.env.POSTHOG_API_KEY;
  const oldHost = process.env.POSTHOG_HOST;
  process.env.POSTHOG_API_KEY = 'phc_fixture';
  process.env.POSTHOG_HOST = 'https://localhost';
  t.after(() => {
    if (oldKey === undefined) delete process.env.POSTHOG_API_KEY;
    else process.env.POSTHOG_API_KEY = oldKey;
    if (oldHost === undefined) delete process.env.POSTHOG_HOST;
    else process.env.POSTHOG_HOST = oldHost;
  });
  const bodies: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    assert.equal(url, 'https://localhost/batch/');
    assert.deepEqual(options.headers, { 'Content-Type': 'application/json' });
    bodies.push(String(options.body));
    return new Response(null, { status: bodies.length === 1 ? 503 : 200 });
  });
  await captureFreeAnalysisSubmit({ leadId: 42, properties: props, now: new Date('2026-12-04T23:45:56Z') });
  assert.equal(bodies.length, 2);
  assert.equal(bodies[0], bodies[1]);
  const envelope = JSON.parse(bodies[0]);
  assert.deepEqual(Object.keys(envelope).sort(), ['api_key', 'batch']);
  assert.equal(envelope.batch.length, 1);
  const [ev] = envelope.batch;
  assert.deepEqual(Object.keys(ev).sort(), ['distinct_id', 'event', 'properties', 'timestamp', 'uuid']);
  assert.equal(ev.timestamp, '2026-12-04T15:00:00.000Z');
  assert.equal(ev.event, 'analise_gratis_submit');
  for (const id of [ev.uuid, ev.distinct_id]) assert.match(id, /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
  assert.notEqual(ev.uuid, ev.distinct_id);
  assert.deepEqual(Object.keys(ev.properties).sort(), ['$geoip_disable', '$process_person_profile', 'analytics_consent', 'product_type', 'source']);
});
