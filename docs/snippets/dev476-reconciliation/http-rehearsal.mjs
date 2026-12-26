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
let observedFull;
let loseRpcResponse = false;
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
    if (loseRpcResponse) {
      loseRpcResponse = false;
      throw new Error('simulated response loss after commit');
    }
    // Ponte exclusiva desta fixture sequencial. Nenhum emissor novo no webhook do app.
    if (result.rows[0].result === 'changed' && p.observed === 'full') observedFull = p.target;
    return { data: result.rows[0].result, error: null };
  },
};
let server;
async function run() {
  await db.connect();
  await db.query(
    'CREATE TABLE profiles(id uuid,role text,is_test boolean,test_ends_at timestamptz); CREATE TABLE subscriptions(id uuid primary key,user_id uuid,product_type text,payment_provider text,stripe_payment_intent_id text,renewed_from uuid,starts_at timestamptz default now(),ends_at timestamptz,refunded_at timestamptz)',
  );
  for (const file of [
    '../../../supabase/migrations/20261214145129_dev476_refund_reconciliation_notices.sql',
    'local-notice-sink.sql',
  ])
    await db.query(await readFile(new URL(file, import.meta.url), 'utf8'));
  // Schema do ensaio local, sem acrescentar campos às migrations dos candidatos.
  await db.query(`ALTER TABLE profiles ADD COLUMN nome text, ADD COLUMN email text;
    ALTER TABLE subscriptions ADD COLUMN purchase_kind text;`);
  await db.query("INSERT INTO profiles VALUES($1,'user',false,null,'Pessoa Teste','contact@example.test')", [user]);
  for (const file of [
    '../../../supabase/migrations/031_free_analyses_leads.sql',
    '../../../supabase/migrations/20261206110000_dev389_free_analysis_marketing_consent.sql',
    '../../../supabase/migrations/20261225004500_dev389_free_analysis_opt_in_email.sql',
    '../../../scripts/sql/verify-dev389-opt-in-email-test.sql',
  ]) {
    if (file.includes('20261225004500')) {
      await db.query(`INSERT INTO free_analyses_leads
        (email,nome_completo,data_nascimento,opt_in,opt_in_data,opt_in_origem,opt_in_versao)
        VALUES ('contact@example.test','Pessoa Teste','1990-01-01',true,now(),'legado','v0')`);
    }
    await db.query(await readFile(new URL(file, import.meta.url), 'utf8'));
  }
  assert.equal((await db.query('SELECT opt_in_email FROM free_analyses_leads')).rows[0].opt_in_email, null);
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
      captured: true,
      amount_captured: row.captured,
      amount_refunded: row.returned,
      refunded: row.refunded ?? row.returned === row.captured,
    };
  };
  stripe.refunds.list = async function* ({ charge }) {
    const row = snapshot();
    for (const index of row.order ?? row.refunds.keys()) {
      const [status, amount] = row.refunds[index];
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
  if (process.argv.includes('--dev496')) {
    const { rehearse } = await import('./retry-local.mjs');
    return rehearse({ db, user, contract, stripe, POST, GET, supabase,
      observe(row) {
        method = 'card';
        step = 'dev496';
        records.unshift({ ...row, method, step, captured: 9800 });
      },
    });
  }
  const { publishAccountCreated, publishAccessAttributes } = await import('../../../src/backend/notifications/notify');
  // Modelo de receptor para o ensaio. Não se conecta ao workflow nem ao Brevo.
  let rejectStage = false;
  let operationalList = null;
  // O receptor local não usa listas 9/21 como chave de envio. Prova antiga sem alias não serve.
  const campaignEligible = async (unsubscribed, blocked) => {
    const proof = await db.query(`SELECT EXISTS(SELECT FROM free_analyses_leads
      WHERE opt_in IS TRUE AND opt_in_email='contact@example.test'
        AND opt_in_origem='analise_gratuita_publica' AND opt_in_data IS NOT NULL) AS valid`);
    return proof.rows[0].valid && !unsubscribed && !blocked;
  };
  const attempts = [];
  server = createServer(async (req, res) => {
    try {
      if (req.url === '/stage') {
        assert.equal(req.headers.authorization, 'local-fixture');
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const { event, data } = JSON.parse(Buffer.concat(chunks).toString());
        assert.equal(data.email, 'contact@example.test');
        assert.equal(data.opt_in, event === 'marketing.account_created' ? false : undefined);
        assert.equal(data.opt_in_data, undefined);
        if (event === 'marketing.access_refunded') assert.deepEqual(Object.keys(data), ['email']);
        attempts.push(event);
        if (rejectStage) return res.writeHead(503).end();
        const list = { 'marketing.payment_confirmed': 9, 'marketing.account_created': 21, 'marketing.access_refunded': 21 }[event];
        assert.ok(list);
        operationalList = list;
        return res.writeHead(200).end();
      }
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
      observedFull = null;
      const response = await POST({
        request: new Request('http://127.0.0.1/api/stripe-webhook', {
          method: 'POST',
          headers: req.headers,
          body: Buffer.concat(chunks),
        }),
      });
      if (observedFull && response.ok) {
        const { rows: [anchor] } = await db.query(
          "SELECT * FROM subscriptions WHERE id=$1 AND refund_blocked IS TRUE AND payment_provider='stripe'", [observedFull]);
        assert.ok(anchor);
        await publishAccessAttributes({ event: 'marketing.access_refunded', origem: 'reembolso',
          userId: anchor.user_id, productType: anchor.product_type, subscription: anchor });
      }
      res.writeHead(response.status).end(await response.text());
    } catch (err) {
      console.error(err);
      res.writeHead(500).end();
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  process.env.N8N_WEBHOOK_MARKETING = origin + '/stage';
  process.env.N8N_EVENTS_WEBHOOK_SECRET = 'local-fixture';
  const access = async () => {
    const response = await fetch(
      origin + '/api/access/product?product=nome_social',
    );
    assert.equal(response.status, 200);
    return (await response.json()).active;
  };
  const drain = async () =>
    Number((await db.query('SELECT dev476_local_sink.drain() n')).rows[0].n);
  async function send(type, expected = 200) {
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
      expected,
    );
  }
  const payment = async () => publishAccessAttributes({
    event: 'marketing.payment_confirmed', origem: 'compra', userId: user,
    productType: 'nome_social', subscription: { id: contract },
  });
  // Reconciliação somente leitura. Divergência não autoriza nova entrega.
  const mismatch = async () => {
    const { rows } = await db.query(`SELECT EXISTS(SELECT FROM subscriptions WHERE user_id=$1
      AND starts_at<=now() AND (ends_at IS NULL OR ends_at>now())
      AND refund_blocked IS NOT TRUE AND refunded_at IS NULL) AS active`, [user]);
    return operationalList !== (rows[0].active ? 9 : 21);
  };
  await publishAccountCreated('contact@example.test', 'Pessoa Teste');
  assert.equal(operationalList, 21);
  assert.equal(await campaignEligible(false, false), false);
  rejectStage = true;
  await payment();
  assert.equal(await access(), true);
  assert.equal(await mismatch(), true);
  assert.equal(attempts.length, 2);
  // Cenário seguinte independente, com confirmação no receptor.
  rejectStage = false;
  attempts.length = 0;
  await payment();
  assert.equal(operationalList, 9);
  assert.equal(await campaignEligible(false, false), false);
  assert.equal(await mismatch(), false);
  await send('refund.updated');
  assert.equal(await access(), false);
  assert.equal(await drain(), 1);
  await send('refund.updated');
  assert.equal(await drain(), 0);
  await payment(); // compra atrasada não deve anular o estorno
  assert.deepEqual(attempts, ['marketing.payment_confirmed', 'marketing.access_refunded']);
  assert.equal(operationalList, 21);
  assert.equal(await mismatch(), false);
  step = 'late';
  await send('refund.failed');
  assert.equal(await access(), true);
  assert.equal(await drain(), 1);
  await send('refund.updated');
  assert.equal(await drain(), 0);
  assert.equal(await access(), true);
  assert.equal(await mismatch(), true); // falha tardia restaurou acesso, sem inventar nova compra
  assert.equal(attempts.length, 2);
  assert.equal((await db.query('SELECT opt_in_email FROM free_analyses_leads')).rows[0].opt_in_email, null);
  console.log('PASS lead proof, alias, lists 21/9, one full, late reversal drift, no blind retry');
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
  loseRpcResponse = true;
  await send('refund.updated', 503);
  assert.equal(loseRpcResponse, false);
  assert.equal((await db.query(
    'SELECT refund_blocked FROM subscriptions WHERE stripe_payment_intent_id=$1', [intent],
  )).rows[0].refund_blocked, true);
  await send('refund.updated');
  assert.equal(await drain(), 1);
  await send('refund.updated');
  assert.equal(await drain(), 0);
  assert.equal(attempts.length, 2);
  // The independent card contract still grants this product.
  assert.equal(await access(), true);
  console.log(
    'HTTP handler + PostgreSQL: access true/false/true; sink 1/0/1/0',
  );
  // Novo integral efetivo em outra compra, com titular ainda coberto pelo cartão.
  method = 'another';
  intent = 'pi_another';
  records.push({ method, step: 'full', captured: 9800, returned: 9800, refunds: [['succeeded',9800]] });
  await db.query("INSERT INTO subscriptions(id,user_id,product_type,payment_provider,stripe_payment_intent_id,ends_at) VALUES($1,$2,'nome_social','stripe',$3,now()+interval '1 day')",
    [randomUUID(), user, intent]);
  await send('refund.updated');
  assert.equal(await drain(), 1);
  assert.equal(await access(), true);
  assert.equal(attempts.length, 2);
  // Synthetic only. A+B settled, A fails while replacement C is pending.
  await db.query('UPDATE subscriptions SET refunded_at=now() WHERE id=$1', [
    contract,
  ]);
  for (const independent of [false, true]) {
    method = independent ? 'blocked' : 'eligible';
    intent = 'pi_' + method;
    const purchase = randomUUID();
    const {
      rows: [original],
    } = await db.query(
      "INSERT INTO subscriptions(id,user_id,product_type,payment_provider,stripe_payment_intent_id,ends_at) VALUES($1,$2,'nome_social','stripe',$3,now()+interval '1 day') RETURNING ends_at::text",
      [purchase, user, intent],
    );
    const fixture = (step, returned, ...statuses) =>
      records.push({
        method,
        step,
        captured: 9800,
        returned,
        refunds: statuses.map((status) => [status, 4900]),
      });
    fixture('ab', 9800, 'succeeded', 'succeeded');
    fixture('unrelated', 4900, 'pending', 'succeeded', 'failed');
    fixture('invalid', 1000, 'failed', 'succeeded', 'pending');
    fixture('mixed', 9800, 'failed', 'succeeded', 'pending');
    fixture('partial-total', 4900, 'failed', 'succeeded', 'pending');
    fixture('bc', 9800, 'failed', 'succeeded', 'succeeded');
    const mixed = records.find(
      (row) => row.method === method && row.step === 'mixed',
    );
    records.push(
      { ...mixed, step: 'reversed', order: [2, 1, 0] },
      { ...mixed, step: 'duplicate', order: [0, 1, 2, 0] },
      { ...mixed, step: 'bad-flag', refunded: false },
    );
    fixture('over', 9800, 'failed', 'succeeded', 'pending', 'pending');
    step = 'ab';
    await send('refund.updated');
    assert.equal(await access(), false);
    assert.equal(await drain(), 1);
    if (independent)
      await db.query('UPDATE subscriptions SET refunded_at=now() WHERE id=$1', [
        purchase,
      ]);
    for (step of ['unrelated', 'invalid', 'duplicate', 'bad-flag', 'over']) {
      await send('refund.failed', 503);
      assert.equal(await access(), false);
      assert.equal(await drain(), 0);
    }
    step = 'reversed';
    await send('refund.failed');
    assert.equal(await access(), !independent);
    assert.equal(await drain(), 1);
    for (step of ['mixed', 'partial-total']) {
      await send('refund.updated');
      assert.equal(await drain(), 0);
      assert.equal(await access(), !independent);
    }
    const current = (
      await db.query(
        'SELECT ends_at::text,refund_blocked,refunded_at IS NOT NULL AS revoked FROM subscriptions WHERE id=$1',
        [purchase],
      )
    ).rows[0];
    assert.deepEqual(current, {
      ...original,
      refund_blocked: false,
      revoked: independent,
    });
    step = 'bc';
    await send('refund.updated');
    assert.equal(await access(), false);
    assert.equal(await drain(), 1);
    await send('refund.failed');
    assert.equal(await drain(), 0);
    // An obsolete A failure cannot undo B+C, even with a stale provider read.
    step = 'mixed';
    await send('refund.failed', 503);
    assert.equal(await access(), false);
    assert.equal(await drain(), 0);
    step = 'bc';
    await send('refund.updated');
    assert.equal(await drain(), 0);
    const episodes = await db.query(
      'SELECT failure_revision IS NOT NULL AS failed FROM refund_status_notice WHERE contract_id=$1 ORDER BY revision',
      [purchase],
    );
    assert.deepEqual(episodes.rows, [{ failed: true }, { failed: false }]);
    const receipts = await db.query(
      'SELECT kind FROM dev476_local_sink.receipts WHERE contract_id=$1 ORDER BY revision, kind',
      [purchase],
    );
    assert.deepEqual(
      receipts.rows.map((row) => row.kind),
      ['confirmation', 'correction', 'confirmation'],
    );
  }
  const count = attempts.length;
  // Nova compra exclusiva. O commit financeiro permanece mesmo se o receptor falhar.
  method = 'failure';
  intent = 'pi_failure';
  records.push({ method, step: 'full', captured: 9800, returned: 9800, refunds: [['succeeded',9800]] });
  await db.query("INSERT INTO subscriptions(id,user_id,product_type,payment_provider,stripe_payment_intent_id,ends_at) VALUES($1,$2,'nome_social','stripe',$3,now()+interval '1 day')",
    [randomUUID(), user, intent]);
  operationalList = 9;
  step = 'full';
  rejectStage = true;
  await send('refund.updated');
  assert.equal(await access(), false);
  assert.equal(await drain(), 1);
  assert.equal(await mismatch(), true);
  rejectStage = false;
  await send('refund.updated');
  assert.equal(attempts.length, count + 1);
  assert.equal(await drain(), 0);
  assert.equal(await mismatch(), true);
  assert.equal(await campaignEligible(false, false), false);
  console.log('PASS refund marketing HTTP 503, persisted block, drift detected, no replay');
  console.log(
    'PASS mixed, unrelated, inconsistent, replay, independent revocation, new episode',
  );
}
try {
  await run();
} finally {
  if (server) await new Promise((resolve) => server.close(resolve));
  await db.end();
  await owner.query('DROP DATABASE ' + database);
  await owner.end();
}
