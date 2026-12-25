import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { selectPort, validateTest } from './sandbox.mjs';

const portal = port => ({ protocol: 'http', port, url: 'https://preview.example.test/' });

test('porta ocupada é preservada', async t => {
  const busy = createServer().listen(0, '0.0.0.0');
  t.after(() => busy.close());
  await once(busy, 'listening');
  const occupied = portal(busy.address().port);
  await assert.rejects(selectPort('cloud', [occupied]), /Nenhuma prévia/);
  assert.ok(busy.listening);
});

test('prioriza 4329 e seleciona a próxima prévia se estiver ocupada', async () => {
  const portals = [portal(4328), { ...portal(4329), url: 'https://preferred.example.test/' }];
  const allFree = (_, port) => port;
  const preferredBusy = (_, port) => port === 4329 ? null : port;
  const preferred = await selectPort('cloud', portals, allFree);
  assert.equal(preferred.port, 4329);
  assert.equal(preferred.url, portals[1].url);
  const selected = await selectPort('cloud', portals, preferredBusy);
  assert.equal(selected.port, 4328);
  assert.equal(selected.host, '0.0.0.0');
  assert.equal(selected.url, portals[0].url);
});

test('sem portal válido não expõe uma porta aleatória na rede', async () => {
  await assert.rejects(selectPort('cloud', [
    { protocol: 'ssh', port: 22 }, portal(8000), portal(8085),
    { ...portal(4329), url: 'http://localhost' }, { protocol: 'http', port: 4328 },
  ]), /Nenhuma prévia/);
  assert.equal((await selectPort('desktop')).host, '127.0.0.1');
});

test('recusa banco divergente e chaves fora do sandbox', () => {
  const url = 'https://kbqrkkltjvmxomrgsrbc.supabase.co';
  const env = {
    SUPABASE_URL: url, PUBLIC_SUPABASE_URL: url,
    SUPABASE_SERVICE_ROLE_KEY: 'mock', PUBLIC_SUPABASE_ANON_KEY: 'mock',
    STRIPE_SECRET_KEY: 'sk_test_mock', STRIPE_PUBLISHABLE_KEY: 'pk_test_mock',
    PUBLIC_STRIPE_PUBLISHABLE_KEY: 'pk_test_mock',
  };
  validateTest(env);
  assert.throws(() => validateTest({ ...env, PUBLIC_SUPABASE_URL: 'https://invalid.test' }), /Supabase/);
  assert.throws(() => validateTest({ ...env, STRIPE_SECRET_KEY: 'invalid' }), /Stripe/);
});
