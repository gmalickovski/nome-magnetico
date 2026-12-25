import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { calcularDiasFavoraveis, calcularMeuCiclo } from './meu-ciclo';

function calcular(nascimento: string, referencia: string) {
  const leitura = calcularMeuCiclo(nascimento, referencia);
  assert.equal(leitura.status, 'calculado');
  if (leitura.status !== 'calculado') throw new Error('Data fora do recorte calculável');
  return [leitura.anoPessoal, leitura.mesPessoal, leitura.diaPessoal];
}

describe('DEV-462: Meu Ciclo (curso, módulos temporais)', () => {
  it('mantém o ano pessoal na virada civil e muda no aniversário', () => {
    assert.equal(calcular('1980-12-02', '2015-12-02')[0], 4);
    assert.equal(calcular('1980-02-10', '2019-02-10')[0], 6);
    assert.equal(calcular('1980-12-02', '2016-01-01')[0], 4);
    assert.equal(calcular('1980-12-02', '2016-12-02')[0], 5);
    assert.equal(calcular('1990-01-03', '2023-01-03')[0], 2); // 11 não é mestre para Ano.
  });

  it('soma o mês civil inteiro à leitura anual', () => {
    assert.equal(calcular('1990-01-09', '2026-11-01')[1], 4);
    assert.equal(calcular('1990-01-09', '2026-12-01')[1], 5);
  });

  it('recalcula os segmentos do mês exatamente no aniversário', () => {
    assert.deepEqual(calcular('1990-01-05', '2023-01-04').slice(0, 2), [3, 4]);
    assert.deepEqual(calcular('1990-01-05', '2023-01-05').slice(0, 2), [4, 5]);
    assert.deepEqual(calcular('1990-10-15', '2026-10-14').slice(0, 2), [7, 8]);
    assert.deepEqual(calcular('1990-10-15', '2026-10-20').slice(0, 2), [8, 9]);
  });

  it('soma os algarismos do mês pessoal e do dia civil; preserva apenas os mestres do resultado', () => {
    assert.deepEqual(calcular('1990-01-01', '2026-08-22').slice(1), [11, 6]);
    assert.deepEqual(calcular('1990-01-09', '2026-01-10').slice(1), [3, 4]);
    assert.deepEqual(calcular('1990-01-01', '2026-06-02').slice(1), [9, 11]);
    assert.deepEqual(calcular('1990-01-04', '2026-12-11').slice(1), [9, 11]);
    assert.deepEqual(calcular('1990-01-09', '2026-01-29').slice(1), [3, 5]);
  });

  it('sinaliza a convenção não documentada de 29/02 sem normalizar datas', () => {
    for (const referencia of ['2025-02-28', '2025-03-01', '2028-02-28']) {
      assert.equal(calcularMeuCiclo('2000-02-29', referencia).status, 'aniversario_bissexto_a_validar');
    }
    assert.equal(calcularMeuCiclo('2000-02-29', '2024-02-29').status, 'calculado');
    assert.throws(() => calcularMeuCiclo('1900-02-29', '2026-01-01'), RangeError);
    assert.throws(() => calcularMeuCiclo('2026-01-02', '2026-01-01'), RangeError);
    assert.throws(() => calcularMeuCiclo('2026-04-31', '2026-05-01'), RangeError);
    assert.throws(() => calcularMeuCiclo('2026-4-01', '2026-05-01'), RangeError);
    assert.throws(() => calcularMeuCiclo('2026-04-01\n', '2026-05-01'), RangeError);
  });

  it('usa o par natalício e limita aos dias que existem no mês consultado', () => {
    assert.deepEqual(calcularDiasFavoraveis('2026-01-01', [5, 6]).dias, [5, 6, 12, 17, 23, 28]);
    assert.deepEqual(calcularDiasFavoraveis('2026-01-01', [1, 7]).dias, [1, 7, 14, 15, 22, 23, 30, 31]);
    assert.deepEqual(calcularDiasFavoraveis('2026-04-01', [1, 7]).dias, [1, 7, 14, 15, 22, 23, 30]);
    assert.deepEqual(calcularDiasFavoraveis('2024-02-29', [1, 1]).dias, Array.from({ length: 29 }, (_, i) => i + 1));
    assert.throws(() => calcularDiasFavoraveis('2026-01-01', [1, 0]), RangeError);
  });
});
