import assert from 'node:assert/strict';
import { test, mock } from 'node:test';
import type { APIContext } from 'astro';

mock.module('../db/supabase', {
  namedExports: {
    supabase: {
      from: () => ({ select: () => ({ eq: (_key: string, id: string) => ({
        maybeSingle: async () => ({
          data: id === 'broken' ? null : { id, role: id === 'admin' ? 'admin' : 'user' },
          error: id === 'broken' ? new Error('DB offline') : null,
        }),
      }) }) }),
    },
  },
});
mock.module('@/sentry/fluxo', { namedExports: { reportRouteError: () => {} } });

const { analystRoute } = await import('./analyst-route');

const context = (options: { role?: string; host?: string; origin?: string; method?: string; contentType?: string }) => {
  const host = options.host ?? 'admin.localhost';
  const method = options.method ?? 'POST';
  const headers = new Headers({ host, 'Content-Type': options.contentType ?? 'application/json' });
  if (options.origin) headers.set('Origin', options.origin);
  return {
    request: new Request(`http://${host}/api/ops/analise/social`, {
      method, headers, ...(method === 'POST' ? { body: '{}' } : {}),
    }),
    locals: options.role ? { user: { id: options.role } } : {},
  } as APIContext;
};

test('DEV-472: não chama análise antes do gate de host, sessão, papel e origem', async () => {
  let runs = 0;
  const handler = analystRoute(() => { runs++; return Response.json({ ok: true }); });
  assert.equal((await handler(context({ role: 'admin', host: 'www.nomemagnetico.com.br' }))).status, 403);
  assert.equal((await handler(context({}))).status, 401);
  assert.equal((await handler(context({ role: 'user' }))).status, 403);
  assert.equal((await handler(context({ role: 'broken' }))).status, 503);
  assert.equal((await handler(context({ role: 'admin', origin: 'https://example.test' }))).status, 403);
  assert.equal((await handler(context({ role: 'admin', contentType: 'text/plain' }))).status, 415);
  assert.equal(runs, 0);
  const ok = await handler(context({ role: 'admin', origin: 'http://admin.localhost' }));
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(runs, 1);
});

test('DEV-472: ops preserva o stream e o status de erro do handler PDF', async () => {
  const handler = analystRoute(() => new Response('%PDF-fixture', {
    headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="fixture.pdf"' },
  }));
  const res = await handler(context({ role: 'admin', method: 'GET' }));
  assert.equal(res.headers.get('Content-Type'), 'application/pdf');
  assert.equal(res.headers.get('Content-Disposition'), 'attachment; filename="fixture.pdf"');
  assert.equal(await res.text(), '%PDF-fixture');
  const blocked = await analystRoute(() => new Response('not found', { status: 404 }))(
    context({ role: 'admin', method: 'GET' }),
  );
  assert.equal(blocked.status, 404);
  assert.equal(blocked.headers.get('Cache-Control'), 'private, no-store');
});
