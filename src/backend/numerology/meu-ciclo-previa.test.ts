import assert from 'node:assert/strict';
import { test } from 'node:test';
import { montarPreviaMeuCiclo, obterDataCivilMeuCiclo } from './meu-ciclo-previa';

const antes = new Date('2027-01-01T02:59:59Z');
const depois = new Date('2027-01-01T03:00:00Z');

test('DEV-464: mês mostrado e chave de leitura viram juntos à meia-noite em São Paulo', () => {
  for (const [agora, dia, mes, valores] of [
    [antes, '2026-12-31', '2026-12', [3, 6, 1]],
    [depois, '2027-01-01', '2027-01', [4, 5, 6]],
  ] as const) {
    assert.deepEqual(obterDataCivilMeuCiclo(agora), { dataCivil: dia, chaveMes: mes });
    const previa = montarPreviaMeuCiclo(null, agora);
    assert.equal(previa.chaveMes, mes);
    if (previa.perfil === 'sem-analise' || previa.ciclo.status !== 'calculado') assert.fail('Ciclo esperado');
    assert.deepEqual([previa.ciclo.anoPessoal, previa.ciclo.mesPessoal, previa.ciclo.diaPessoal], valores);
    assert.equal(previa.idInicial, 'harmonizado');
    assert.equal(new Set(previa.nomes.map(n => n.expressao)).size > 1, true);
    assert.equal(previa.calendario.status, 'amostra_ficticia');
  }
});

test('DEV-464: perfil sem análise, leitura gratuita e 29/02 têm estados diferentes', () => {
  assert.equal(montarPreviaMeuCiclo('sem-analise', depois).perfil, 'sem-analise');
  const gratuita = montarPreviaMeuCiclo('gratuita', depois);
  if (gratuita.perfil === 'sem-analise') assert.fail('Leitura gratuita esperada');
  assert.deepEqual(gratuita.nomes.map(n => n.id), ['nascimento']);
  assert.equal(gratuita.ciclo.status, 'calculado');
  assert.equal(gratuita.calendario.status, 'catalogo_pendente');
  const bissexto = montarPreviaMeuCiclo('bissexto', depois);
  if (bissexto.perfil === 'sem-analise') assert.fail('Perfil de bissexto esperado');
  assert.equal(bissexto.ciclo.status, 'aniversario_bissexto_a_validar');
});
