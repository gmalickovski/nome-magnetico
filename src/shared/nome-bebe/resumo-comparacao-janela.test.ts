import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resumoComparacaoJanela } from './resumo-comparacao-janela';

test('names two different tradeoffs without changing order or choosing a winner', () => {
  const a = { nome: 'Sol', media: 83.5, livres: 17, total: 29 };
  const b = { nome: 'Lua', media: 81, livres: 24, total: 29, explicacao: 'Ressalva existente' };
  const finalistas = Object.freeze([b, a]);
  const texto = resumoComparacaoJanela(finalistas)!;
  assert.match(texto, /Maior média na janela: Sol \(83,5\/100\)/);
  assert.match(texto, /Mais dias sem bloqueio: Lua \(24\/29\)/);
  assert.match(texto, /não equivalem a dias favoráveis/);
  assert.match(texto, /data real pode mudar/);
  assert.match(texto, /ressalva de estilo/);
  assert.equal(finalistas[0], b);
});

test('uses ties as displayed, including rounded averages and matching counts', () => {
  const texto = resumoComparacaoJanela([
    { nome: 'Sol', media: 82.33, livres: 22, total: 29 },
    { nome: 'Lua', media: 82.34, livres: 22, total: 29 },
  ])!;
  assert.match(texto, /Empate na média exibida \(82,3\/100\): Lua · Sol/);
  assert.match(texto, /Empate em dias sem bloqueio \(22\/29\)/);
  assert.doesNotMatch(texto, /estilo/);
});

test('skips single, invalid or incompatible legacy inputs', () => {
  const a = { nome: 'Sol', media: 82, livres: 22, total: 29 };
  assert.equal(resumoComparacaoJanela([a]), null);
  for (const invalido of [{ media: NaN }, { total: 28 }, { livres: -1 }, { nome: 'SOL' }]) {
    assert.equal(resumoComparacaoJanela([a, { ...a, nome: 'Lua', ...invalido }]), null);
  }
});
