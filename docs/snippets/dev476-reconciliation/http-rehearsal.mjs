// Run with tsx --experimental-test-module-mocks on a disposable Unix-socket PG17.
import assert from 'node:assert/strict';
import { mock } from 'node:test';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';

const { Client } = (await import(process.env.PG_DRIVER ?? 'pg')).default;
const settings = { host: '/tmp/dev476pg', port: 55476, user: 'localtest' };
const database = 'dev476_http_' + randomUUID().replaceAll('-', '');
const owner = new Client({ ...settings, database: 'postgres' });
const db = new Client({ ...settings, database });
await owner.connect();
await owner.query('CREATE DATABASE ' + database);
const user = randomUUID();
const contract = randomUUID();
const supabase = {
  from(table) {
    const parts = [];
    const values = [];
    let single = false;
    function filter(column, op, value) {
      assert.match(column, /^\w+$/);
      values.push(value);
      parts.push(column + op + '$' + values.length);
      return query;
    }
    const query = {
      select() {
        return query;
      },
      limit() {
        return query;
      },
      eq(c, v) {
        return filter(c, '=', v);
      },
      gt(c, v) {
        return filter(c, '>', v);
      },
      is(c, v) {
        assert.equal(v, null);
        parts.push(c + ' IS NULL');
        return query;
      },
      not(c, op, v) {
        assert.equal(op, 'is');
        assert.equal(v, true);
        parts.push(c + ' IS NOT TRUE');
        return query;
      },
      maybeSingle() {
        single = true;
        return query;
      },
      single() {
        single = true;
        return query;
      },
      async then(resolve, reject) {
        try {
          const source = {
            profiles: 'SELECT * FROM profiles',
            subscriptions: 'SELECT * FROM subscriptions',
            refund_state:
              "SELECT contract_id,revision::int, json_build_object('user_id',user_id) subscriptions FROM refund_state JOIN subscriptions ON subscriptions.id=contract_id",
          }[table];
          assert.ok(source);
          const { rows } = await db.query(
            source + ' WHERE ' + parts.join(' AND '),
            values,
          );
          resolve({ data: single ? rows[0] : rows, error: null });
        } catch (err) {
          reject(err);
        }
      },
    };
    return query;
  },
  async rpc(name, p) {
    assert.equal(name, 'apply_refund_observation');
    const result = await db.query(
      'SELECT public.apply_refund_observation($1,$2,$3,$4,$5,$6,$7) result',
      [
        p.target,
        p.intent,
        p.charge_id,
        p.expected_revision,
        p.observed,
        p.succeeded_ids,
        p.failed_ids,
      ],
    );
    return { data: result.rows[0].result, error: null };
  },
};
let server;
try {
  await db.connect();
  await db.query(
    'CREATE TABLE profiles(id uuid,role text,is_test boolean,test_ends_at timestamptz); CREATE TABLE subscriptions(id uuid primary key,user_id uuid,product_type text,payment_provider text,stripe_payment_intent_id text,renewed_from uuid,starts_at timestamptz default now(),ends_at timestamptz,refunded_at timestamptz)',
  );
  for (const file of ['../../../supabase/migrations/20261214145129_dev476_refund_reconciliation_notices.sql', 'local-notice-sink.sql'])
    await db.query(await readFile(new URL(file, import.meta.url), 'utf8'));
  await db.query("INSERT INTO profiles VALUES($1,'user',false,null)", [user]);
  await db.query(
    "INSERT INTO subscriptions(id,user_id,product_type,payment_provider,stripe_payment_intent_id,ends_at) VALUES($1,$2,'nome_social','stripe','pi_local',now()+interval '1 day')",
    [contract, user],
  );
  mock.module('../../../src/backend/db/supabase', {
    namedExports: { supabase },
  });
  process.env.STRIPE_SECRET_KEY = 'sk_test_local_only';
  process.env.STRIPE_WEBHOOK_SECRET = randomUUID();
  const { stripe } = await import('../../../src/backend/payments/stripe');
  const records = (
    await readFile(new URL('sandbox-facts.jsonl', import.meta.url), 'utf8')
  )
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
  let method = 'card';
  let step = 'initial';
  let intent = 'pi_local';
  const snapshot = () =>
    records.find((row) => row.method === method && row.step === step);
  stripe.charges.retrieve = async (id) => {
    const row = snapshot();
    return {
      id,
      status: 'succeeded',
      payment_intent: intent,
      currency: 'brl',
      amount_captured: row.captured,
      amount_refunded: row.returned,
      refunded: row.returned === row.captured,
    };
  };
  stripe.refunds.list = async function* ({ charge }) {
    for (const [index, [status, amount]] of snapshot().refunds.entries()) {
      yield {
        id: 're_local_' + method + index,
        charge,
        payment_intent: intent,
        currency: 'brl',
        amount,
        status,
      };
    }
  };
  const { POST } = await import('../../../src/pages/api/stripe-webhook');
  const { GET } = await import('../../../src/pages/api/access/product');
  server = createServer(async (req, res) => {
    try {
      if (
        req.method === 'GET' &&
        req.url === '/api/access/product?product=nome_social'
      ) {
        const response = await GET({
          url: new URL(req.url, 'http://127.0.0.1'),
          locals: { user: { id: user } },
        });
        res.writeHead(response.status).end(await response.text());
        return;
      }
      assert.equal(req.method, 'POST');
      assert.equal(req.url, '/api/stripe-webhook');
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const response = await POST({
        request: new Request('http://127.0.0.1/api/stripe-webhook', {
          method: 'POST',
          headers: req.headers,
          body: Buffer.concat(chunks),
        }),
      });
      res.writeHead(response.status).end(await response.text());
    } catch (err) {
      console.error(err);
      res.writeHead(500).end();
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  const access = async () => {
    const response = await fetch(
      origin + '/api/access/product?product=nome_social',
    );
    assert.equal(response.status, 200);
    return (await response.json()).active;
  };
  const drain = async () =>
    Number((await db.query('SELECT dev476_local_sink.drain() n')).rows[0].n);
  async function send(type) {
    const body = JSON.stringify({
      id: 'evt_local',
      type,
      livemode: false,
      data: {
        object: {
          object: 'refund',
          charge: 'ch_' + method,
          payment_intent: intent,
        },
      },
    });
    const signature = stripe.webhooks.generateTestHeaderString({
      payload: body,
      secret: process.env.STRIPE_WEBHOOK_SECRET,
    });
    assert.equal(
      (
        await fetch(origin + '/api/stripe-webhook', {
          method: 'POST',
          body,
          headers: { 'stripe-signature': signature },
        })
      ).status,
      200,
    );
  }
  assert.equal(await access(), true);
  await send('refund.updated');
  assert.equal(await access(), false);
  assert.equal(await drain(), 1);
  await send('refund.updated');
  assert.equal(await drain(), 0);
  step = 'late';
  await send('refund.failed');
  assert.equal(await access(), true);
  assert.equal(await drain(), 1);
  await send('refund.updated');
  assert.equal(await drain(), 0);
  assert.equal(await access(), true);
  method = 'pix';
  step = 'partial';
  intent = 'pi_pix';
  await db.query(
    "INSERT INTO subscriptions(id,user_id,product_type,payment_provider,stripe_payment_intent_id,ends_at) VALUES($1,$2,'nome_social','stripe',$3,now()+interval '1 day')",
    [randomUUID(), user, intent],
  );
  await send('refund.updated');
  assert.equal(await drain(), 0);
  step = 'full';
  await send('refund.updated');
  assert.equal(await drain(), 1);
  await send('refund.updated');
  assert.equal(await drain(), 0);
  // The independent card contract still grants this product.
  assert.equal(await access(), true);
  console.log(
    'HTTP handler + PostgreSQL: access true/false/true; sink 1/0/1/0',
  );
} finally {
  if (server) await new Promise((resolve) => server.close(resolve));
  await db.end();
  await owner.query('DROP DATABASE ' + database);
  await owner.end();
}
