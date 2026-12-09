import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import { it } from 'node:test';
import { captureFreeAnalysisSubmit } from './free-analysis-submit';
import { posthogEventUuid, shutdownPostHogServer } from './posthog-server';

it('suprime sem aceite e deduplica o submit consentido com a atribuição original', async t => {
  const oldEnv = { POSTHOG_API_KEY: process.env.POSTHOG_API_KEY, POSTHOG_HOST: process.env.POSTHOG_HOST };
  process.env.POSTHOG_API_KEY = 'phc_fixture';
  process.env.POSTHOG_HOST = 'https://localhost';
  t.after(async () => {
    await shutdownPostHogServer();
    for (const [key, value] of Object.entries(oldEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const status = 503;
  const events: { uuid: string; distinct_id: string; properties: Record<string, unknown> }[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    assert.equal(new URL(url).hostname, 'localhost');
    const body = options.body instanceof Uint8Array ? gunzipSync(options.body).toString() : String(options.body);
    events.push(...JSON.parse(body).batch);
    return new Response('{}', { status: events.length === 1 ? status : 200 });
  });
  const input = { leadId: 42, properties: { utm_source: 'fixture', source: 'server_teste_bloqueio' } };
  await captureFreeAnalysisSubmit(input);
  assert.equal(events.length, 0);

  const consentedDistinctId = '019af9f2-48f0-7a88-9a68-3c0202feb366';
  for (let i = 0; i < 2; i++) await captureFreeAnalysisSubmit({ ...input, consentedDistinctId });
  assert.equal(events.length, 2);
  assert.equal(events[1].uuid, events[0].uuid);
  assert.equal(events[0].properties.distinct_id ?? events[0].distinct_id, consentedDistinctId);
  assert.equal(events[0].uuid, posthogEventUuid('analise_gratis_submit', '42'));
  assert.equal(events[0].properties.utm_source, 'fixture');
  assert.equal(events[0].properties.analytics_consent, true);
});
