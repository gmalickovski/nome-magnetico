import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { dataCentralDaJanela, montarCalendario, type DiaNome } from './calendario.ts';
import { gerarJanelaDatas } from '../../backend/numerology/products/nome-bebe-chat/janela.ts';

describe('DEV-359 · calendário dos dias possíveis', () => {
  it('usa os dias reais, separa os meses e alinha pelo dia da semana', () => {
    const j = gerarJanelaDatas('03/04/2027')!;
    const dias: DiaNome[] = j.datas.map((data) => ({ data, status: 'bom' }));
    const meses = montarCalendario(dias, j.centro);
    assert.deepEqual(meses.map((m) => m.rotulo), ['Março 2027', 'Abril 2027']);
    const celulas = meses.flatMap((m) => m.semanas.flat()).filter((c) => c !== null);
    assert.equal(celulas.length, 29);
    assert.equal(celulas[0]!.dia, 20);
    assert.equal(celulas.at(-1)!.dia, 17);
    assert.deepEqual(celulas.filter((c) => c!.prevista).map((c) => c!.data), ['03/04/2027']);
    // 03/04/2027 é sábado: última coluna.
    assert.ok(meses[1]!.semanas[0]![6]!.prevista);
    assert.equal(dataCentralDaJanela(dias), '03/04/2027');
  });
});
