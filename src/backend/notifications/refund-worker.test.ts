import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomBytes, randomUUID } from 'node:crypto';
import { createRefundWorker, type RefundPool, type RefundTransport } from './refund-worker';

function fixture() {
  const secret = randomBytes(32);
  const row = { contract_id: randomUUID(), revision: '1', channel: 'confirmation' as const, state: 'queued' };
  const pool: RefundPool = {
    async query(sql, values) {
      if (sql.includes('SELECT')) {
        return { rows: ['queued','accepted','unknown','in_flight'].includes(row.state) ? [{ ...row }] : [] };
      }
      const [next, id, revision, previous] = values;
      if (row.state !== previous || row.contract_id !== id || row.revision !== revision) return { rows: [] };
      row.state = next;
      return { rows: [{ ...row }] };
    },
  };
  const calls: string[] = [];
  const transport: RefundTransport = {
    async submit({ key }) {
      assert.equal(row.state, 'in_flight');
      calls.push(key);
      return 'accepted';
    },
    async lookup() { return null; },
  };
  return { row, calls, transport, worker: () => createRefundWorker(pool, transport, secret) };
}

test('concurrent reservations, restart, inconclusive and mismatched receipts cannot resend', async () => {
  const { row, calls, transport, worker } = fixture();
  await Promise.all([worker()(), worker()()]);
  assert.equal(calls.length, 1);
  assert.equal(row.state, 'accepted');
  assert.equal((await worker()()).unresolved, 1);
  transport.lookup = async () => ({ key: 'different', status: 'sent' });
  assert.equal((await worker()()).unresolved, 1);
  transport.lookup = async () => { throw Error('offline'); };
  assert.equal((await worker()()).errors, 1);
  assert.equal(row.state, 'accepted');
  transport.lookup = async ({ key }) => {
    assert.equal(key, calls[0]);
    return { key, status: 'delivered' };
  };
  assert.equal((await worker()()).resolved, 1);
  await worker()();
  assert.equal(calls.length, 1);
  assert.equal(row.state, 'delivered');
});

test('ambiguous handoff stays reserved and the next episode uses a fresh key', async () => {
  const { row, calls, transport, worker } = fixture();
  transport.submit = async ({ key }) => { calls.push(key); throw Error('timeout'); };
  assert.equal((await worker()()).errors, 1);
  assert.equal(row.state, 'in_flight');
  await worker()();
  assert.equal(calls.length, 1);
  row.revision = '3';
  row.state = 'queued';
  await worker()();
  assert.equal(calls.length, 2);
  assert.notEqual(calls[0], calls[1]);
});
