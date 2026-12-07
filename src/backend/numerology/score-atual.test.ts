import { it } from 'node:test';
import assert from 'node:assert/strict';
import { notaV3Atual } from './score-atual';
import { avaliarNome } from './score';

it('DEV-421: usa a nota de hoje, não a salva (66 salvo × 64 no chat)', () => {
  const nome = 'Maria da Silva Souza';
  const data = '12/03/1990';
  const hoje = avaliarNome(nome, data).score_v3;
  assert.equal(notaV3Atual(nome, data, hoje === 66 ? 10 : 66), hoje);
});

it('DEV-421: sem nome ou data, fica com a nota salva', () => {
  assert.equal(notaV3Atual('', '12/03/1990', 70), 70);
  assert.equal(notaV3Atual('Maria', null, 70), 70);
  assert.equal(notaV3Atual('Maria', null, null), null);
});
