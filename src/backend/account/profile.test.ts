import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewProfile, type Profile } from './profile';

const scope = { sessionUserId: 'self', ownerId: 'self' };
const birth = Object.freeze({ birth_name: 'Fixture A', birth_date: '1990-01-01' });
const lead = Object.freeze({ birth_name: 'Fixture B', birth_date: '1991-02-02' });
const saved = Object.freeze({ ownerId: 'self', saved: birth, confirmed: false });
const read = (profile: Profile) => async () => ({ profile, lead });

test('rejeita antes de consultar o perfil', async () => {
  assert.equal(await reviewProfile({ ...scope, ownerId: 'other' }, async () => assert.fail(), { kind: 'open' }), null);
});

test('conflito no hub, chat, cancelamento e reload não confirma nem substitui', async () => {
  for (const kind of ['open', 'candidate', 'cancel', 'open', 'confirm'] as const) {
    const result = await reviewProfile(scope, read(saved), { kind, reviewed: lead });
    assert.ok(result?.conflict);
    assert.deepEqual(result.profile, saved);
    assert.equal(result.mapa, null);
  }
});

test('somente lead exige confirmação exata e explícita', async () => {
  const empty = { ...saved, saved: null };
  for (const kind of ['open', 'cancel', 'open', 'confirm'] as const) {
    const result = await reviewProfile(scope, read(empty), { kind, reviewed: birth });
    assert.deepEqual(result?.profile, empty);
    assert.deepEqual(result?.review, kind === 'cancel' ? null : lead);
  }
  const result = await reviewProfile(scope, read(empty), { kind: 'confirm', reviewed: lead });
  assert.deepEqual(result?.mapa, lead);
  assert.deepEqual(result?.ciclo?.base, lead);
});

test('a lente é do titular, candidato e Bebê não alteram a base confirmada', async () => {
  const confirmed = { ...saved, confirmed: true };
  const result = await reviewProfile(scope, read(confirmed), { kind: 'in-use', name: 'Fixture C' });
  assert.ok(result);
  assert.deepEqual(result.ciclo, { base: birth, lens: 'Fixture C' });
  assert.deepEqual(result.mapa, birth);
  for (const kind of ['candidate', 'baby', 'confirm'] as const) {
    const next = await reviewProfile(scope, read(result.profile), { kind, reviewed: lead });
    assert.deepEqual(next, result);
  }
});
