import assert from 'node:assert/strict';
import { test } from 'node:test';
import { montarPreviaMeuCiclo, obterDataCivilMeuCiclo } from './meu-ciclo-previa';

const fonteFicticia = {
  versao: 'fixture-previa-v1',
  consultarPar: async (mes: number, dia: number) => mes === 1 && dia === 1 ? [2, 8] as const : null,
};

const antes = new Date('2027-01-01T02:59:59Z');
const depois = new Date('2027-01-01T03:00:00Z');

test('DEV-464: mês mostrado e chave de leitura viram juntos à meia-noite em São Paulo', async () => {
  for (const [agora, dia, mes, valores] of [
    [antes, '2026-12-31', '2026-12', [3, 6, 1]],
    [depois, '2027-01-01', '2027-01', [4, 5, 6]],
  ] as const) {
    assert.deepEqual(obterDataCivilMeuCiclo(agora), { dataCivil: dia, chaveMes: mes });
    const previa = await montarPreviaMeuCiclo(null, agora, fonteFicticia);
    assert.equal(previa.chaveMes, mes);
    if (previa.perfil === 'sem-analise' || previa.ciclo.status !== 'calculado') assert.fail('Ciclo esperado');
    assert.deepEqual([previa.ciclo.anoPessoal, previa.ciclo.mesPessoal, previa.ciclo.diaPessoal], valores);
    assert.equal(previa.idInicial, 'harmonizado');
    assert.equal(new Set(previa.nomes.map(n => n.expressao)).size > 1, true);
    assert.equal(previa.calendario.status, 'amostra_ficticia');
  }
});

test('DEV-464: perfil sem análise, leitura gratuita e 29/02 têm estados diferentes', async () => {
  assert.equal((await montarPreviaMeuCiclo('sem-analise', depois, fonteFicticia)).perfil, 'sem-analise');
  const gratuita = await montarPreviaMeuCiclo('gratuita', depois, fonteFicticia);
  if (gratuita.perfil === 'sem-analise') assert.fail('Leitura gratuita esperada');
  assert.deepEqual(gratuita.nomes.map(n => n.id), ['nascimento']);
  assert.equal(gratuita.ciclo.status, 'calculado');
  assert.equal(gratuita.calendario.status, 'catalogo_pendente');
  const bissexto = await montarPreviaMeuCiclo('bissexto', depois, fonteFicticia);
  if (bissexto.perfil === 'sem-analise') assert.fail('Perfil de bissexto esperado');
  assert.equal(bissexto.ciclo.status, 'aniversario_bissexto_a_validar');
});

test('DEV-464: sem par na fonte, a prévia mantém o cálculo e não inventa datas', async () => {
  const previa = await montarPreviaMeuCiclo(null, depois, { versao: 'fixture-vazia', consultarPar: async () => null });
  if (previa.perfil === 'sem-analise') assert.fail('Harmonização esperada');
  assert.equal(previa.ciclo.status, 'calculado');
  assert.deepEqual(previa.calendario, { status: 'catalogo_pendente' });
});

test('DEV-464: horário de verão de São Paulo, meia-noite suprimida e hora repetida', () => {
  for (const [instante, dia] of [
    ['2018-11-04T02:59:59Z', '2018-11-03'], ['2018-11-04T03:00:00Z', '2018-11-04'],
    ['2019-02-17T02:00:00Z', '2019-02-16'], ['2019-02-17T03:00:00Z', '2019-02-17'],
  ]) assert.equal(obterDataCivilMeuCiclo(new Date(instante)).dataCivil, dia);
});

test('DEV-464: aniversário muda ano e mês no dia certo, sem projetar o dia 1', async () => {
  for (const [caso, data, ano, mes] of [
    ['janeiro', '2023-01-04', 3, 4], ['janeiro', '2023-01-05', 4, 5],
    ['outubro', '2026-10-14', 7, 8], ['outubro', '2026-10-15', 8, 9],
  ] as const) {
    const p = await montarPreviaMeuCiclo(caso, new Date(data + 'T03:00:00Z'), fonteFicticia);
    if (p.perfil === 'sem-analise' || p.ciclo.status !== 'calculado') assert.fail();
    assert.deepEqual([p.ciclo.anoPessoal, p.ciclo.mesPessoal], [ano, mes]);
    assert.equal(p.calendario.status, 'catalogo_pendente');
  }
});

test('DEV-464: apenas lentes pessoais elegíveis, com preferência por adotado e atual', async () => {
  for (const caso of ['harmonizacao', 'atual', 'gratuita']) {
    const p = await montarPreviaMeuCiclo(caso, depois, fonteFicticia);
    if (p.perfil === 'sem-analise') assert.fail();
    const ids = ['harmonizado', 'atual', 'nascimento'].slice(caso === 'gratuita' ? 2 : caso === 'atual' ? 1 : 0);
    assert.deepEqual(p.nomes.map(n => n.id), ids);
    assert.equal(p.idInicial, ids[0]);
  }
});
