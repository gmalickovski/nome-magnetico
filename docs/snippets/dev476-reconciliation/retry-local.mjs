// Executado apenas no banco temporário do http-rehearsal. Sem endpoint público.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

export async function rehearse({ db, user, contract, stripe, POST, GET, supabase, observe }) {
  const { constructWebhookEvent } = await import('../../../src/backend/payments/stripe');
  const path = '/api/stripe-webhook';
  const target = 'evt_local_full';
  const other = randomUUID();
  await db.query(`INSERT INTO subscriptions
    (id,user_id,product_type,payment_provider,stripe_payment_intent_id,ends_at)
    VALUES($1,$2,'nome_bebe','stripe','pi_other',now()+interval '1 day')`, [other, user]);
  let currentId;
  let armed = true;
  let calls = 0;
  let writes = 0;
  const rpc = supabase.rpc;
  supabase.rpc = async (name, args) => {
    assert.equal(name, 'apply_refund_observation');
    assert.equal(args.target, contract);
    assert.equal(args.intent, 'pi_local');
    assert.equal(args.charge_id, 'ch_local');
    if (armed && currentId === target && args.observed === 'full') {
      armed = false;
      throw new Error('local before write');
    }
    writes++;
    return rpc(name, args);
  };
  // Uma entrega por vez. A falha é injetada na RPC, nunca via cabeçalho público.
  const server = createServer(async (req, res) => {
    if (req.url !== path || req.method !== 'POST') return res.writeHead(404).end();
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const raw = Buffer.concat(chunks);
    let event;
    try {
      event = constructWebhookEvent(raw, req.headers['stripe-signature']);
    } catch {
      return res.writeHead(400).end();
    }
    const obj = event?.data?.object;
    if (!/^evt_local_(partial|pending|full|late)$/.test(event?.id) || event?.livemode !== false || obj?.livemode !== false ||
        !['refund.updated', 'refund.failed'].includes(event.type) ||
        obj.charge !== 'ch_local' || obj.payment_intent !== 'pi_local') {
      return res.writeHead(403).end();
    }
    if (currentId !== undefined) return res.writeHead(409).end();
    currentId = event.id;
    calls++;
    try {
      const response = await POST({ request: new Request(origin + path, {
        method: 'POST', body: raw, headers: req.headers,
      }) });
      res.writeHead(response.status).end();
    } catch {
      res.writeHead(500).end();
    } finally {
      currentId = undefined;
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  const payload = (id, livemode = false, objectMode = false) => JSON.stringify({
    id, type: id === 'evt_local_late' ? 'refund.failed' : 'refund.updated',
    livemode, data: { object: {
      object: 'refund', id: id === 'evt_local_partial' ? 're_local_card0' : 're_local_card1',
      charge: 'ch_local', payment_intent: 'pi_local', livemode: objectMode,
    } },
  }, null, 2);
  const sign = body => stripe.webhooks.generateTestHeaderString({
    payload: body, secret: process.env.STRIPE_WEBHOOK_SECRET,
  });
  async function deliver(body, signature = sign(body)) {
    const response = await fetch(origin + path, {
      method: 'POST', body, headers: signature ? { 'stripe-signature': signature } : {},
    });
    return response.status;
  }
  async function check(state, revision) {
    const { rows } = await db.query(`SELECT state, revision::int
      FROM refund_state WHERE contract_id=$1`, [contract]);
    assert.deepEqual(rows, [{ state, revision }]);
    const notices = await db.query(`SELECT contract_id, revision::int, confirmation, correction,
      failure_revision::int FROM refund_status_notice`);
    const late = state === 'failed';
    assert.deepEqual(notices.rows, revision < 3 ? [] : [{
      contract_id: contract, revision: 3, failure_revision: late ? 5 : null,
      confirmation: late ? 'suppressed' : 'queued', correction: late ? 'suppressed' : 'waiting',
    }]);
    for (const product of ['nome_social', 'nome_bebe']) {
      const result = await GET({ url: new URL('/api/access/product?product=' + product, origin),
        locals: { user: { id: user } } });
      assert.equal(result.status, 200);
      assert.equal((await result.json()).active, product === 'nome_bebe' || state !== 'full');
    }
    assert.equal(writes, revision);
  }
  try {
    const full = payload(target);
    assert.equal((await fetch(origin + path)).status, 404);
    assert.equal(await deliver(full, null), 400);
    assert.equal(await deliver(full + ' ', sign(full)), 400);
    assert.equal(await deliver(full, sign(payload('evt_other'))), 400);
    for (const mode of [true, null, 'false']) {
      assert.equal(await deliver(payload(target, mode)), 403);
      assert.equal(await deliver(payload(target, false, mode)), 403);
    }
    assert.equal(await deliver(payload('evt_other')), 403);
    assert.equal(await deliver(full.replace('pi_local', 'pi_other')), 403);
    const missing = JSON.parse(full);
    delete missing.livemode;
    assert.equal(await deliver(JSON.stringify(missing)), 403);
    const nested = JSON.parse(full);
    delete nested.data.object.livemode;
    assert.equal(await deliver(JSON.stringify(nested)), 403);
    assert.equal(calls, 0);
    await check('none', 0);
    const first = ['succeeded', 4900];
    observe({ returned: 4900, refunds: [first] });
    assert.equal(await deliver(payload('evt_local_partial')), 200);
    await check('partial', 1);
    observe({ returned: 9800, refunds: [first, ['pending', 4900]] });
    assert.equal(await deliver(payload('evt_local_pending')), 200);
    await check('pending', 2);
    observe({ returned: 9800, refunds: [first, ['succeeded', 4900]] });
    // Simulador local de transporte. Uma única nova tentativa condicionada ao 503.
    async function retryOnce(body) {
      const status = await deliver(body);
      if (status !== 503) return [status];
      assert.equal(armed, false);
      await check('pending', 2);
      await delay(25);
      return [status, await deliver(body)];
    }
    assert.deepEqual(await retryOnce(full), [503, 200]);
    await check('full', 3);
    assert.equal(await deliver(full), 200);
    await check('full', 4);
    observe({ returned: 4900, refunds: [first, ['failed', 4900]] });
    assert.equal(await deliver(payload('evt_local_late')), 200);
    await check('failed', 5);
    assert.equal(await deliver(full), 200);
    await check('failed', 6);
    console.log('PASS local DEV-496 | partial 200, pending 200, evt_local_full 503@rev2 -> 200@rev3, replay 200@rev4, queued=1, late + stale replay restored, other active');
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}
