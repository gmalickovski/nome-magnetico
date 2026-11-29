import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { coresDoNome } from './cores-nome';
import { calcularExpressao } from '../../backend/numerology/numbers';

const nomes = (expressao: number) => coresDoNome(expressao).map((x) => x.nome);

describe('DEV-359 · cores que combinam com o nome', () => {
  it('Antônio Araújo (Expressão 3)', () => {
    assert.deepEqual(nomes(calcularExpressao('Antônio Araújo')), ['Violeta', 'Vinho', 'Púrpura', 'Vermelho']);
  });

  it('mantém o número mestre 11 (Júlia Serafim)', () => {
    assert.deepEqual(nomes(calcularExpressao('Júlia Serafim')), ['Branco', 'Violeta', 'Cores claras']);
  });

  it('cobre todos os números de Expressão', () => {
    for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 22]) assert.ok(coresDoNome(n).length, `expressão ${n}`);
  });
});
