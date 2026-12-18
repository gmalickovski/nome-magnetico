import assert from 'node:assert/strict';
import { it, mock } from 'node:test';

let clients = 0;
const writes: { id: string; updates: Record<string, string> }[] = [];
let reports = 0;
let noMatch = false;
mock.module('../../../backend/db/supabase', {
  namedExports: {
    createUserClient(token: string) {
      assert.equal(token, 'fixture');
      clients++;
      return { from(table: string) {
        assert.equal(table, 'profiles');
        return { update(updates: Record<string, string>) {
          return { eq(key: string, id: string) {
            assert.equal(key, 'id');
            writes.push({ id, updates });
            const error = updates.birth_date === '1990-02-31' ? { code: '22008', message: 'fixture rejected invalid date' } : null;
            return { select(column: string) {
              assert.equal(column, 'id');
              return { async maybeSingle() { return { data: noMatch ? null : { id }, error }; } };
            } };
          } };
        } };
      } };
    },
  },
});
mock.module('../../../sentry/fluxo', { namedExports: { reportRouteError() { reports++; } } });
const { POST } = await import('./save-base-profile');
const send = (birth_date: string, birth_name = 'Nome Fictício') => POST({
  locals: { user: { id: 'fixture-owner' }, accessToken: 'fixture' },
  request: new Request('http://localhost/api/user/save-base-profile', {
    method: 'POST',
    body: JSON.stringify({ birth_date, birth_name, gender: 'Neutro' }),
  }),
} as Parameters<typeof POST>[0]);

it('data inexistente e nome vazio após trim retornam 400 sem consultar o banco ou alertar', async () => {
  assert.equal((await send('31/02/1990')).status, 400);
  assert.equal((await send('29/02/1996', '  ')).status, 400);
  assert.equal(clients, 0);
  assert.equal(writes.length, 0);
  assert.equal(reports, 0);
});

it('data bissexta válida é gravada em ISO somente no perfil autenticado', async () => {
  assert.equal((await send('29/02/1996', '  Nome Fictício  ')).status, 200);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].id, 'fixture-owner');
  assert.equal(writes[0].updates.birth_date, '1996-02-29');
  assert.equal(writes[0].updates.birth_name, 'Nome Fictício');
});

it('não confirma atualização se o perfil autenticado não retornou uma linha', async () => {
  noMatch = true;
  const response = await send('29/02/1996');
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: 'Perfil não encontrado' });
  assert.equal(reports, 0);
});
