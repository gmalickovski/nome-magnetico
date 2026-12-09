import assert from 'node:assert/strict';
import { it, mock } from 'node:test';
import { createClient } from '@supabase/supabase-js';

const accountTables = [
  'analyses', 'subscriptions', 'support_tickets', 'magnetic_names', 'social_name_inputs',
  'chat_checkout_choices', 'trial_redemptions', 'access_code_uses',
];
const sessions = ['alice', 'bia'];
let failedTable = '';
const queries: URL[] = [];

const client = createClient('http://localhost:12345', 'fixture', {
  global: { fetch: async (input, init) => {
    const url = new URL(String(input));
    if (url.pathname === '/auth/v1/user') {
      const id = new Headers(init?.headers).get('authorization')?.replace('Bearer ', '');
      return sessions.includes(id ?? '') ? Response.json({ id, email: id + '@example.invalid' })
        : Response.json({ message: 'invalid' }, { status: 401 });
    }
    queries.push(url);
    const table = url.pathname.split('/').at(-1)!;
    if (table === failedTable) return Response.json({ message: 'internal fixture detail' }, { status: 400 });
    const q = url.searchParams;
    const fields = q.get('select')!.split(',');
    assert.ok(!fields.includes('*'));
    let rows: Record<string, unknown>[] = sessions.flatMap(account => {
      const row = { id: account + '-' + table, user_id: account };
      if (table === 'profiles') return [{ ...row, id: account }];
      if (table === 'magnetic_names') return Array.from({ length: 501 }, (_, i) => ({ ...row, id: row.id + '-' + i }));
      if (table !== 'support_messages') return [row];
      return [
        ['customer', 'public', 'failed'], ['team', 'public', 'sent'],
        ['team', 'public', 'failed'], ['customer', 'internal', 'sent'],
      ].map(([sender_type, visibility, delivery_status], i) => ({
        ...row, id: row.id + i, ticket_id: account + '-support_tickets', sender_type, visibility, delivery_status,
      }));
    });
    for (const col of ['id', 'user_id', 'visibility']) {
      if (q.has(col)) rows = rows.filter(row => 'eq.' + row[col] === q.get(col));
    }
    if (table === 'support_messages') {
      assert.equal(q.get('or'), '(sender_type.eq.customer,delivery_status.eq.sent)');
      rows = rows.filter(row => q.get('ticket_id') === 'in.(' + row.ticket_id + ')' &&
        (row.sender_type === 'customer' || row.delivery_status === 'sent'));
    }
    const offset = Number(q.get('offset'));
    return Response.json(rows.slice(offset, offset + Number(q.get('limit') ?? 1)).map(row =>
      Object.fromEntries(fields.map(field => [field, row[field] ?? field]))));
  } },
});
mock.module('../../../backend/db/supabase', { namedExports: { supabase: client } });
mock.module('../../../sentry/fluxo', { namedExports: { reportRouteError() {} } });
const { GET } = await import('./export-data');
const request = (id?: string) => GET({ cookies: { get: () => id ? { value: id } : undefined } } as Parameters<typeof GET>[0]);

it('exporta cada conta separadamente, com projeções explícitas, suporte público e paginação', async () => {
  for (const id of sessions) {
    queries.length = 0;
    const res = await request(id);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('cache-control'), 'private, no-store');
    assert.match(res.headers.get('content-disposition')!, /attachment/);
    const out = await res.json();
    assert.equal(out.profile.id, id);
    for (const table of ['profiles', ...accountTables]) {
      const pages = queries.filter(q => q.pathname.endsWith('/' + table));
      assert.ok(pages.length > 0, table);
      for (const page of pages) assert.equal(page.searchParams.get(table === 'profiles' ? 'id' : 'user_id'), 'eq.' + id, table);
      const rows = table === 'profiles' ? [out.profile] : table === 'support_tickets' ? out.support.tickets : out[table];
      assert.ok(rows.every((row: { id: string }) => row.id.startsWith(id)));
      assert.equal(rows.length, table === 'magnetic_names' ? 501 : 1);
    }
    assert.deepEqual(out.support.messages.map((m: { id: string }) => m.id), [id + '-support_messages0', id + '-support_messages1']);
    assert.doesNotMatch(JSON.stringify(out), /trial_code|stripe_session_id|app_source|"role"|code_id/);
  }
});

it('nega sessões ausentes ou inválidas e descarta o arquivo inteiro se uma consulta falhar', async () => {
  for (const id of [undefined, 'expired']) assert.equal((await request(id)).status, 401);
  failedTable = 'access_code_uses';
  try {
    const res = await request('alice');
    assert.equal(res.status, 500);
    assert.equal(res.headers.get('cache-control'), 'private, no-store');
    assert.equal(res.headers.get('content-disposition'), null);
    assert.deepEqual(Object.keys(await res.json()), ['error']);
  } finally { failedTable = ''; }
});
