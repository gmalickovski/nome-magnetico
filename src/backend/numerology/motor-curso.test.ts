import assert from 'node:assert/strict';
import { it } from 'node:test';
import { calcularValor } from './core';
import { calcularCurso } from './motor-curso';
import { calcularCincoNumeros } from './numbers';

function mapa(nomeNascimento: string, nascimento = '1990-10-15', referencia = '2026-10-14') {
  const resultado = calcularCurso({ contexto: 'mapa', modelo: 'pessoal', nomeNascimento, nascimento, referencia });
  if (resultado.contexto !== 'mapa') throw new Error('Modelo incorreto');
  return resultado;
}

it('isola o candidato da compra DEV-260, inclusive na mesma execução', () => {
  const antigo = () => calcularCincoNumeros('Cauê Lima', '15/10/1990');
  const antes = antigo();
  assert.deepEqual([antes.expressao, antes.motivacao], [4, 3]);
  const novo = mapa('Cauê Lima');
  assert.equal(novo.metodo, 'curso-letra-v1-candidato');
  assert.deepEqual(novo.expressao, { soma: 22, numero: 22 });
  assert.equal(novo.motivacao?.numero, 3);
  assert.deepEqual(antigo(), antes);
  assert.equal(calcularValor('Ô'), 14);
  assert.deepEqual(mapa('Antônio Araújo').expressao, { soma: 48, numero: 3 });
});

it('prancha, Tabela e Gráfico p. 1, Expressão pp. 1–2 e Motivação p. 1', () => {
  for (const [nome, soma] of [['X', 6], ['Ç', 6], ['Ô', 5], ['Ò', 5], ['Å', 8], ['D’Angelo', 30]] as const) {
    assert.equal(mapa(nome).expressao.soma, soma);
    assert.deepEqual(mapa(nome.normalize('NFD')), mapa(nome));
  }
  assert.equal(mapa('Yara').motivacao, null);
  assert.equal(mapa('X').motivacao, null);
  assert.deepEqual(mapa("D'Angelo"), mapa('D’Angelo'));
  assert.deepEqual(mapa('  Cauê  de Lima Silva '.normalize('NFD')), mapa('Cauê de Lima Silva'));
  assert.equal(mapa('Maria Araújo').expressao.numero, 11);
  assert.equal(mapa('Júlia Serafim').expressao.numero, 11);
  assert.equal(mapa('Maria Bonifacio').motivacao?.numero, 11);
  assert.equal(mapa('Maria Rocha').motivacao?.numero, 11);
  for (const nome of ['', 'A1', 'A★', 'A’', 'A\u0301\u0301']) assert.throws(() => mapa(nome), RangeError);
});

it('Destino pp. 1–2, com segundo cálculo e validação civil antes da aritmética', () => {
  assert.equal(mapa('Ana', '1962-10-21').destino, 22);
  assert.equal(mapa('Ana', '1948-08-01').destino, 4);
  assert.equal(mapa('Ana', '1970-01-02').destino, 11);
  assert.equal(mapa('Ana', '1980-02-29').destino, 22);
  assert.throws(() => mapa('Ana', '1971-02-29'), RangeError);
  assert.equal(mapa('Ana', '1980-02-29').ciclo.status, 'aniversario_bissexto_a_validar');
});

it('os quatro triângulos reproduzem as seis primeiras letras das aulas, sem trânsito variável', () => {
  const t = mapa('Albert', '1980-03-14').triangulos;
  assert.deepEqual(t.vida.linhas[0], [1, 3, 2, 5, 2, 4]);
  assert.deepEqual(t.pessoal.linhas[0], [6, 8, 7, 1, 7, 9]);
  assert.deepEqual(t.social.linhas[0], [4, 6, 5, 8, 5, 7]);
  assert.deepEqual(t.destino.linhas[0], [9, 2, 1, 4, 1, 3]);
  assert.deepEqual(t.destino.linhas[1], [2, 3, 5, 5, 4]);
  assert.ok(!('arcanoAtual' in t.vida));
  assert.deepEqual(mapa('AAA').triangulos.vida.sequenciasNegativas, ['111']);
});

it('Mapa e Ciclo usam a mesma referência civil e a mesma revisão temporal', () => {
  for (const [referencia, mes] of [['2026-10-14', 8], ['2026-10-20', 9]] as const) {
    const nascimento = '1990-10-15';
    const { ciclo } = calcularCurso({ contexto: 'ciclo', nascimento, referencia });
    assert.deepEqual(ciclo, mapa('Ana', nascimento, referencia).ciclo);
    assert.deepEqual(ciclo, mapa('Cauê Lima', nascimento, referencia).ciclo);
    assert.equal(ciclo.status, 'calculado');
    assert.equal(ciclo.mesPessoal, mes);
    assert.equal(ciclo.versaoMetodo, 'meu-ciclo-v1');
  }
});
