import assert from 'node:assert/strict';
import { test } from 'node:test';
import { abrirMes, resumo } from './ciclo-fixture';

const sim = { autorizado: true, consentido: true, visivel: true, abertura: true };
test('DEV-468: coorte da primeira leitura, convite sem leitura e retorno único inclusive na virada', () => {
  const inicial = abrirMes({}, '2026-12', sim);
  assert.equal(abrirMes(inicial, '2026-12', sim), inicial);
  assert.equal(abrirMes(inicial, '2027-02', sim), inicial);
  const volta = abrirMes(inicial, '2027-01', sim);
  assert.equal(abrirMes(volta, '2027-01', sim), volta);
  assert.deepEqual(resumo([{}, inicial, volta]), { convidados: 3, ativos: 2, retornos: 1 });
  assert.deepEqual(abrirMes({ primeira: '2027-01' }, '2027-02', sim), { primeira: '2027-01', segunda: '2027-02' });
});
test('DEV-468: sem autorização, consentimento, visibilidade ou abertura não conta', () => {
  for (const chave of Object.keys(sim)) {
    for (const anterior of [{}, { primeira: '2026-12' }]) {
      assert.equal(abrirMes(anterior, '2027-01', { ...sim, [chave]: false }), anterior);
    }
  }
});
