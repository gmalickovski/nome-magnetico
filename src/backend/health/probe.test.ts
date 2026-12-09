import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHealthProbe } from './probe';

const deep = new URL('http://localhost/api/health?deep=1');

for (const healthy of [true, false]) {
  test('concurrent callers share a read and TTL starts at completion: healthy=' + healthy, async () => {
    let clock = 0, reads = 0, reports = 0;
    let finish!: (value: boolean) => void;
    const probe = createHealthProbe({
      now: () => clock,
      readDatabase: () => { reads++; return new Promise(resolve => { finish = resolve; }); },
      reportFailure: () => { reports++; },
    });
    const requests = Array.from({ length: 10 }, () => probe(deep));
    assert.equal(reads, 1);
    clock = 1500;
    finish(healthy);
    for (const res of await Promise.all(requests)) {
      assert.equal(res.headers.get('cache-control'), 'no-store');
      assert.equal(res.status, healthy ? 200 : 503);
      assert.deepEqual(await res.json(), healthy
        ? { status: 'ok', db: 'ok', ms: 1500, cached: false, ageSeconds: 0 }
        : { status: 'degraded', db: 'error', cached: false, ageSeconds: 0 });
    }
    assert.equal(reports, healthy ? 0 : 1);
    clock += 29_999;
    const cached = await probe(deep);
    assert.equal(cached.status, healthy ? 200 : 503);
    const body = await cached.json();
    assert.equal(body.cached, true);
    assert.equal(body.ageSeconds, 29);
    assert.equal(reads, 1);
    clock++;
    const next = probe(deep);
    assert.equal(reads, 2);
    finish(!healthy);
    assert.equal((await next).status, healthy ? 503 : 200);
  });
}

test('failures are sanitized and reports count only suppressed failed reads', async () => {
  let clock = 0, reads = 0;
  const reports: number[] = [];
  const probe = createHealthProbe({
    now: () => clock,
    readDatabase: async () => { reads++; throw new Error('private transport detail'); },
    reportFailure: (_timeout, suppressed) => { reports.push(suppressed); },
  });
  for (clock of [0, 15_000, 30_000, 45_000, 60_000]) {
    const res = await probe(deep);
    assert.equal(res.status, 503);
    assert.ok(!(await res.text()).includes('private'));
  }
  assert.equal(reads, 3);
  assert.deepEqual(reports, [0]);
  clock = 300_000;
  await probe(deep);
  assert.deepEqual(reports, [0, 2]);
});

test('simple and invalid probes skip the database and Sentry', async () => {
  const probe = createHealthProbe({ readDatabase: () => assert.fail('unexpected read'), reportFailure: () => assert.fail('unexpected report') });
  for (const [query, code, status] of [['', 200, 'ok'], ['?deep=0', 400, 'invalid_request']] as const) {
    const res = await probe(new URL('http://localhost/api/health' + query));
    assert.equal(res.status, code);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await res.json(), { status });
  }
});
