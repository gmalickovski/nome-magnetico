import assert from 'node:assert/strict';
import test from 'node:test';
import { exemplo, validar } from './snapshot';

test('recusa dados inválidos sem reproduzir a entrada no erro', () => {
  for (const alteracao of [
    { nascimento: '2025-02-29' }, { nascimento: '2030-01-01' }, { referencia: '2026-13-01' },
    { nomeNascimento: ' ' }, { nomeEmUso: 'Outro' }, { versao: 2 }, { capitulos: [] },
    { capitulos: [...exemplo.capitulos, exemplo.capitulos[0]] },
    { capitulos: [{ ...exemplo.capitulos[0], titulo: 'Destino 8' }] },
  ]) assert.throws(() => validar({ ...exemplo, ...alteracao }), /^Error: Amostra inválida$/);
});

test('o retrato é uma cópia imutável até os capítulos e parágrafos', () => {
  const fonte = structuredClone(exemplo);
  const s = validar(fonte);
  fonte.capitulos[0].numero = 99;
  assert.equal(s.capitulos[0].numero, 7);
  for (const item of [s, s.capitulos, ...s.capitulos, s.conclusao, s.conclusao.paragrafos])
    assert.ok(Object.isFrozen(item));
});
