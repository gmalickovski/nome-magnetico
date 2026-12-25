// Only called from readers.cjs against a new database on the disposable socket.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { createHash, createHmac, randomBytes, randomUUID } = require('node:crypto');
const { createServer } = require('node:http');
const { once } = require('node:events');
const { createRequire } = require('node:module');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const mcp = path.resolve(__dirname, '../../../nm-client-mcp');
const sdk = createRequire(path.join(mcp, 'package.json'));
const { Client } = sdk('@modelcontextprotocol/sdk/client/index.js');
const { SSEClientTransport } = sdk('@modelcontextprotocol/sdk/client/sse.js');

async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server.address().port;
}
async function port() {
  const server = createServer();
  const number = await listen(server);
  server.close();
  return number;
}
module.exports = async ({ query, one, user, other, purchase, email, settings, database }) => {
  const restPort = await port(),
    mcpPort = await port();
  const rest = 'http://127.0.0.1:' + restPort;
  const origin = 'http://127.0.0.1:' + mcpPort;
  const secret = randomBytes(48).toString('hex');
  const appSecret = randomBytes(32).toString('hex');
  const token = randomUUID();
  const hash = createHash('sha256').update(token).digest('hex');
  function jwt(role, sub = user) {
    const encode = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
    const payload =
      encode({ alg: 'HS256', typ: 'JWT' }) +
      '.' +
      encode({ role, sub, exp: Math.floor(Date.now() / 1000) + 300 });
    return payload + '.' + createHmac('sha256', secret).update(payload).digest('base64url');
  }
  function request(role, route, body, sub) {
    return fetch(rest + '/' + route, {
      method: body ? 'POST' : 'GET',
      headers: {
        'content-type': 'application/json',
        ...(role === 'anon' ? {} : { authorization: 'Bearer ' + jwt(role, sub) }),
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });
  }
  const children = [],
    clients = [];
  async function start(bin, args, env, url) {
    const child = spawn(bin, args, {
      env: { PATH: process.env.PATH, ...env },
      stdio: ['ignore', 'ignore', 'inherit'],
    });
    children.push(child);
    for (let i = 0; i < 150; i++) {
      if (child.exitCode !== null) break;
      try {
        if ((await fetch(url, { signal: AbortSignal.timeout(1000) })).ok) return;
      } catch {}
      await delay(100);
    }
    throw new Error('Local service failed to start: ' + bin);
  }
  let appCalls = 0;
  const proxy = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    if (req.url.startsWith('/rest/v1/')) {
      const headers = new Headers(req.headers);
      for (const h of ['host', 'connection', 'content-length', 'accept-encoding']) headers.delete(h);
      const result = await fetch(rest + req.url.slice(8), {
        method: req.method,
        headers,
        body: body || undefined,
      });
      res.writeHead(result.status, {
        'content-type': result.headers.get('content-type') || 'application/json',
      });
      res.end(await result.text());
      return;
    }
    const signature = createHmac('sha256', appSecret)
      .update(req.headers['x-internal-timestamp'] + '.' + body)
      .digest('hex');
    if (
      req.url !== '/api/internal/client-mcp/score' ||
      req.headers['x-internal-signature'] !== signature ||
      JSON.parse(body).userId !== user
    ) {
      res.writeHead(403);
      res.end();
      return;
    }
    appCalls++;
    res.end(JSON.stringify({ ok: true, score: 81 }));
  });
  try {
    const proxyUrl = 'http://127.0.0.1:' + (await listen(proxy));
    await start(
      process.env.POSTGREST_BIN,
      [],
      {
        PGRST_DB_URI:
          'postgres://' +
          settings.user +
          '@/' +
          database +
          '?host=' +
          encodeURIComponent(settings.host) +
          '&port=' +
          settings.port,
        PGRST_DB_SCHEMAS: 'public,client_mcp',
        PGRST_DB_ANON_ROLE: 'anon',
        PGRST_SERVER_HOST: '127.0.0.1',
        PGRST_SERVER_PORT: String(restPort),
        PGRST_JWT_SECRET: secret,
        PGRST_LOG_LEVEL: 'error',
        PGRST_DB_CONFIG: 'false',
      },
      rest + '/',
    );
    const args = {
      target: purchase,
      intent: 'pi_local',
      charge_id: 'ch_local',
      expected_revision: 2,
      observed: 'full',
      succeeded_ids: ['second'],
      failed_ids: ['first'],
    };
    for (const role of ['anon', 'authenticated']) {
      for (const [route, body] of [
        ['refund_state'],
        ['refund_status_notice'],
        ['rpc/apply_refund_observation', args],
        ['rpc/redeem_access_trial', { p_trial_code: 'DEMO', p_user_id: user, p_user_email: email }],
      ]) {
        const response = await request(role, route, body);
        assert.equal(
          response.status,
          role === 'anon' ? 401 : 403,
          role + ' ' + route + ' ' + response.status,
        );
        assert.equal((await response.json()).code, '42501');
      }
    }
    for (const role of ['anon', 'authenticated', 'service_role']) {
      const denied = await fetch(rest + '/rpc/verify_client_access', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'content-profile': 'client_mcp',
          ...(role === 'anon' ? {} : { authorization: 'Bearer ' + jwt(role) }),
        },
        body: JSON.stringify({ p_token_hash: 'fake', p_cost: 0 }),
      });
      assert.ok([401, 403].includes(denied.status));
      assert.equal((await denied.json()).code, '42501');
    }
    const view = 'user_status?select=id,has_active_plan';
    assert.deepEqual(await (await request('authenticated', view)).json(), [
      { id: user, has_active_plan: true },
    ]);
    assert.deepEqual(await (await request('authenticated', view + '&id=eq.' + user, null, other)).json(), []);
    assert.equal((await (await request('service_role', view)).json()).length, 2);
    assert.equal((await request('service_role', 'refund_state')).status, 200);
    const forbidden = await request('service_role', 'refund_state', {
      contract_id: randomUUID(),
      intent: 'fake',
    });
    assert.equal(forbidden.status, 403);
    assert.equal((await forbidden.json()).code, '42501');
    const computed = 'subscriptions?select=id,subscription_is_active&id=eq.' + purchase;
    assert.deepEqual(await (await request('authenticated', computed)).json(), [
      { id: purchase, subscription_is_active: true },
    ]);
    await query(
      `INSERT INTO client_mcp.client_tokens(user_id,subscription_id,token_hash,quota_limit,expires_at)
      VALUES($1,$2,$3,1,now()+interval '1 day')`,
      [user, purchase, hash],
    );
    await start(
      process.execPath,
      [path.join(mcp, 'dist/index.js')],
      {
        MCP_PORT: String(mcpPort),
        MCP_HOST: '127.0.0.1',
        APP_URL: proxyUrl,
        INTERNAL_HMAC_SECRET: appSecret,
        SUPABASE_URL: proxyUrl,
        SUPABASE_ANON_KEY: jwt('nm_client_mcp_bot'),
      },
      origin + '/healthz',
    );
    const headers = { authorization: 'Bearer ' + token };
    const connect = async () => {
      const client = new Client({ name: 'local-476', version: '1' });
      clients.push(client);
      await client.connect(
        new SSEClientTransport(new URL(origin + '/sse'), {
          requestInit: { headers },
          eventSourceInit: {
            fetch: (url, init) => fetch(url, { ...init, headers: { ...init.headers, ...headers } }),
          },
        }),
        { timeout: 10000 },
      );
      return client;
    };
    const call = (client) =>
      client.callTool({ name: 'consultar_score_comprador', arguments: {} }, undefined, { timeout: 10000 });
    const used = async () => (await one('SELECT used_count FROM client_mcp.client_tokens')).used_count;
    assert.equal((await fetch(origin + '/sse')).status, 401);
    await query('UPDATE client_mcp.client_tokens SET user_id=$1', [other]);
    assert.equal((await fetch(origin + '/sse', { headers, signal: AbortSignal.timeout(4000) })).status, 403);
    await query('UPDATE client_mcp.client_tokens SET user_id=$1', [user]);
    await query("UPDATE subscriptions SET starts_at=now()+interval '1 hour' WHERE id=$1", [purchase]);
    assert.equal((await fetch(origin + '/sse', { headers, signal: AbortSignal.timeout(4000) })).status, 403);
    await query("UPDATE subscriptions SET starts_at=now()-interval '2 days' WHERE id=$1", [purchase]);
    const a = await connect(),
      b = await connect();
    assert.equal(await used(), 0);
    assert.equal(
      await (await request('service_role', 'rpc/apply_refund_observation', args)).json(),
      'changed',
    );
    assert.deepEqual(await (await request('authenticated', view)).json(), [
      { id: user, has_active_plan: false },
    ]);
    assert.deepEqual(await (await request('authenticated', computed)).json(), [
      { id: purchase, subscription_is_active: false },
    ]);
    assert.equal((await call(a)).isError, true);
    assert.equal(appCalls, 0);
    assert.equal(await used(), 0);
    const failed = {
      ...args,
      expected_revision: 3,
      observed: 'failed',
      failed_ids: ['second'],
      succeeded_ids: [],
    };
    assert.equal(
      await (await request('service_role', 'rpc/apply_refund_observation', failed)).json(),
      'changed',
    );
    const results = await Promise.all([call(a), call(b)]);
    assert.equal(results.filter((r) => !r.isError && JSON.parse(r.content[0].text).score === 81).length, 1);
    assert.equal(results.filter((r) => r.isError).length, 1);
    assert.equal(await used(), 1);
    assert.equal((await fetch(origin + '/sse', { headers })).status, 429);
    assert.equal(
      (await one("SELECT count(*)::int AS n FROM client_mcp.mcp_client_audit WHERE status='success'")).n,
      1,
    );
    console.log('PASS REST roles, RLS, RPC, SSE, owner, hot revocation, HMAC, last quota and audit');
  } finally {
    await Promise.allSettled(clients.map((c) => c.close()));
    await Promise.all(
      children.map(async (child) => {
        if (child.exitCode !== null || child.signalCode !== null) return;
        const closing = once(child, 'close');
        child.kill();
        await closing;
      }),
    );
    proxy.closeAllConnections();
    proxy.close();
  }
};
