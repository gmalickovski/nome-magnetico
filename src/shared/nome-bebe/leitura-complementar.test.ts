import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avaliarCandidatoLivre } from '../../backend/numerology/products/shared/avaliar-candidato';
import { leituraComplementarBebe } from './leitura-complementar';

test('apresenta frequência e fonte calculadas e distingue dia previsto de nascimento', () => {
  const av = avaliarCandidatoLivre('Ana Clara Santana', '13/06/2027');
  assert.ok(av.tendenciasOcultas.length);
  assert.ok(av.debitosCarmicos.some(d => d.numero === 13));
  const prevista = leituraComplementarBebe(av, true);
  const nascimento = leituraComplementarBebe(av, false);
  for (const { numero, frequencia } of av.tendenciasOcultas) {
    assert.ok(prevista.tendencias.includes(`número ${numero} (${frequencia} aparições)`));
  }
  assert.match(prevista.debitos, /13 \([^)]*dia previsto/);
  assert.match(nascimento.debitos, /13 \([^)]*dia de nascimento/);
  assert.equal(prevista.tendencias, nascimento.tendencias);
});

test('não inventa tendência ou débito quando não calculados', () => {
  const sem = leituraComplementarBebe({ tendenciasOcultas: [], debitosCarmicos: [] }, true);
  assert.match(sem.tendencias, /^Nenhum número/);
  assert.match(sem.debitos, /^Nenhum débito/);
});
