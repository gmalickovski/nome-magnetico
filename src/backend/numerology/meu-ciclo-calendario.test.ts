import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lerCalendarioFavoravel } from './meu-ciclo-calendario';

test('DEV-464: catálogo privado recebe somente mês/dia e a resposta não expõe o par', async () => {
  const chamadas: number[][] = [];
  assert.deepEqual(await lerCalendarioFavoravel('1992-08-15', '2027-02-01', {
    versao: 'fixture',
    consultarPar: async (mes, dia) => { chamadas.push([mes, dia]); return [2, 4]; },
  }), {
    status: 'disponivel', versaoMetodo: 'meu-ciclo-v1', versaoCatalogo: 'fixture',
    dias: [2, 4, 8, 10, 14, 16, 20, 22, 26, 28],
  });
  assert.deepEqual(chamadas, [[8, 15]]);
});

test('DEV-464: 29/02 pode ter datas favoráveis sem inventar a virada do Ano Pessoal', async () => {
  const calendario = await lerCalendarioFavoravel('2000-02-29', '2027-02-28', {
    versao: 'fixture',
    consultarPar: async (mes, dia) => { assert.deepEqual([mes, dia], [2, 29]); return [6, 8]; },
  });
  assert.equal(calendario.status, 'disponivel');
});

test('DEV-464: sem fonte válida, não inventa datas nem vaza erro do provedor', async () => {
  for (const consultarPar of [
    async () => null,
    async () => [0, 12] as const,
    async () => { throw new Error('erro restrito do provedor'); },
  ]) {
    assert.deepEqual(await lerCalendarioFavoravel('2000-01-01', '2027-02-01', {
      versao: 'fixture', consultarPar,
    }), { status: 'catalogo_pendente' });
  }
});

test('DEV-464: data inválida é rejeitada antes de consultar o catálogo', async () => {
  await assert.rejects(lerCalendarioFavoravel('2001-02-29', '2027-02-01', {
    versao: 'fixture',
    consultarPar: async () => assert.fail('fonte consultada indevidamente'),
  }), RangeError);
});
