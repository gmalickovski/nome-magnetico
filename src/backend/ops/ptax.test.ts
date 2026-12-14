import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makePtaxLoader, ptaxAverage } from './ptax';

const item = (day: string, cotacaoVenda: number, time = '13:02:00.000') => ({
  dataHoraCotacao: `${day} ${time}`, cotacaoVenda,
});
const sample = [
  item('2026-12-11', 2, '10:00:00'),
  item('2026-12-10', 6), item('2026-12-03', 90), item('2026-12-09', 3),
  item('2026-12-11', 9), item('2026-12-15', 95), item('2026-12-32', 66),
];
test('PTAX usa três dias distintos, último boletim e média aritmética sem inventar fim de semana', () => {
  const value = ptaxAverage({ value: sample }, '2026-11-30', '2026-12-14');
  assert.equal(value?.brlPerUsd, 6);
  assert.equal(value?.asOf, '2026-12-11');
  assert.deepEqual(value?.dates, ['2026-12-11', '2026-12-10', '2026-12-09']);
});
test('PTAX incompleta ou conflitante fica indisponível', () => {
  assert.equal(ptaxAverage({ value: [sample[0], sample[4], sample[1]] }, '2026-11-30', '2026-12-14'), undefined);
  assert.equal(ptaxAverage({ value: [...sample, item('2026-12-11', 99)] }, '2026-11-30', '2026-12-14'), undefined);
});
test('PTAX usa cache compartilhado, timeout e não retorna valor inventado após falha da fonte', async () => {
  let calls = 0;
  const now = new Date('2026-12-14T15:00:00Z');
  const load = makePtaxLoader(async (input, init) => {
    calls++;
    assert.equal(new URL(String(input)).searchParams.get('@dataFinalCotacao'), "'12-14-2026'");
    assert.ok(init?.signal);
    return calls === 1 ? Response.json({ value: sample }) : new Response('', { status: 503 });
  });
  const results = await Promise.all([load(now), load(now)]);
  assert.equal(results[0]?.brlPerUsd, 6);
  assert.equal(calls, 1);
  assert.equal(await load(new Date(+now + 3_600_001)), undefined);
  assert.equal(await load(new Date(+now + 3_600_002)), undefined);
  assert.equal(calls, 2);
  const throws = makePtaxLoader(async () => { throw new Error('offline'); });
  assert.equal(await throws(now), undefined);
});
