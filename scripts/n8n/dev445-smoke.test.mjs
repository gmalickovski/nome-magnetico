import test from 'node:test';
import assert from 'node:assert/strict';
import { routeIncident } from './dev445-smoke.mjs';
const message = 'Sentry smoke test — Nome Magnético (server)';
const eventID = 'a'.repeat(32);
const event = { eventID, groupID: '123', release: 'fixture', title: 'Error: ' + message,
  tags: [{ key: 'smoke', value: 'server' }, { key: 'environment', value: 'production' }],
  entries: [{ type: 'exception', data: { values: [{ type: 'Error', value: message }] } }] };
const fixture = { project: 'nome-magnetico', authenticated: true, events: [event],
  receipts: [{ project: 'nome-magnetico', release: 'fixture', eventId: eventID }],
  issue: { id: '123', count: '1' }, complete: true };
for (const source of ['webhook', 'poll']) {
  test(source + ' requires exact event, release, tag and independent receipt', () => {
    const route = delta => routeIncident({ ...fixture, source, ...delta });
    assert.equal(route({}), 'smoke');
    for (const delta of [{ receipts: [] }, { project: 'another' }, { authenticated: false },
      { events: [{ ...event, release: '' }] }, { events: [{ ...event, tags: [] }] },
      { events: [{ ...event, title: 'HTTP 500' }] },
      { events: [{ ...event, contexts: { response: { status_code: 500 } } }] },
      { events: [{ ...event, tags: [...event.tags, { key: 'http.status_code', value: '503' }] }] },
      { events: [event, { ...event, title: 'real error' }] }]) assert.equal(route(delta), 'alert');
  });
}
test('poll keeps incomplete, stale and duplicate batches', () => {
  for (const delta of [{ complete: false }, { issue: { id: '123', count: 2 } },
    { issue: { id: '456', count: 1 } }, { issue: { id: '123', count: 2 }, events: [event, event] }]) {
    assert.equal(routeIncident({ ...fixture, source: 'poll', ...delta }), 'alert');
  }
});

import { classifyCandidate } from './dev445-smoke.mjs';
import { smoke } from '../deploy/activate.mjs';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('deploy confirmation drives both candidate entries; failed smoke and lookup errors alert', async t => {
  const root = await mkdtemp(join(tmpdir(), 'dev445-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, '.env'), 'INTERNAL_API_SECRET=fixture');
  const log = t.mock.method(console, 'log', () => {});
  t.mock.method(console, 'warn', () => {});
  for (const status of [503, 200]) {
    await smoke(root, async (url, opts) => {
      assert.equal(new URL(url).pathname, '/api/internal/sentry-test');
      assert.equal(opts.headers['X-Internal-Secret'], 'fixture');
      return Response.json({ ok: true, eventId: eventID }, { status });
    });
    const io = { listIssueEvents: async () => ({ ids: [eventID], complete: true }),
      getEvent: async () => event, getReceipts: async () => log.mock.calls.map(call =>
        ({ ...fixture.receipts[0], eventId: call.arguments[0] })) };
    for (const source of ['webhook', 'poll']) {
      const candidate = { ...fixture, eventID, source };
      assert.equal(await classifyCandidate(candidate, io), status === 200 ? 'smoke' : 'alert');
      assert.equal(await classifyCandidate(candidate, { ...io, getEvent: async () => { throw Error(); } }), 'alert');
    }
  }
});
