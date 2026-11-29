import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ARCANO_BEBE, SIGNIFICADO_NUMERO_BEBE, conexoesArcanoNumeros, textoArcanoBebe } from './temperamento-pais';

const INTERNO = /\bcursos?\b|\baulas?\b|apostila|método/i;

describe('DEV-359 · arcano do bebê cruzado com os números', () => {
  it('tem texto próprio para os arcanos 1 a 9, citando o nome do bebê e sem nada interno', () => {
    for (let n = 1; n <= 9; n++) {
      const a = ARCANO_BEBE[n]!;
      const texto = textoArcanoBebe(a.ladoEmocional, 'Lívia');
      assert.match(texto, /Lívia/, `arcano ${n}`);
      assert.doesNotMatch(texto, /\{nome\}/);
      assert.doesNotMatch(Object.values(a).join(' '), INTERNO);
    }
  });

  it('lê os cinco números, começando pela Motivação, e marca o que repete o arcano', () => {
    const r = conexoesArcanoNumeros({ primeiroNome: 'Lívia', arcano: 4, motivacao: 3, impressao: 6, expressao: 9, destino: 22, missao: 4 });
    assert.deepEqual(r.map((c) => c.chave), ['motivacao', 'impressao', 'expressao', 'destino', 'missao']);
    assert.deepEqual(r.filter((c) => c.repete).map((c) => c.chave), ['missao']);
    assert.match(r[0]!.texto, /vida íntima e afetiva/);
    assert.match(r[0]!.texto, /do Imperador/);
    assert.match(r[3]!.texto, /número mestre/);
  });

  it('número repetido em outra ponta não repete a mesma explicação', () => {
    const r = conexoesArcanoNumeros({ primeiroNome: 'Lívia', arcano: 4, motivacao: 3, impressao: 6, expressao: 9, destino: 6, missao: 6 });
    assert.equal(new Set(r.map((c) => c.texto)).size, 5);
    assert.match(r[1]!.texto, /cuidado, harmonia/);
    assert.match(r[3]!.texto, /aparece de novo, como na Impressão/);
    assert.doesNotMatch(r[4]!.texto, /cuidado, harmonia/);
  });

  it('cobre todas as combinações de arcano e número', () => {
    for (let arcano = 1; arcano <= 9; arcano++) {
      for (const n of Object.keys(SIGNIFICADO_NUMERO_BEBE).map(Number)) {
        const r = conexoesArcanoNumeros({ primeiroNome: 'Theo', arcano, motivacao: n, impressao: n, expressao: n, destino: n, missao: n });
        assert.equal(r.length, 5);
        for (const c of r) assert.doesNotMatch(c.texto, /undefined|\{nome\}/);
      }
    }
  });
});
