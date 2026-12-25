import assert from 'node:assert/strict';
import { it } from 'node:test';
import { retratoCiclo, type RevisaoCiclo } from './recorte-ciclo';

const base: RevisaoCiclo = {
  modulo: 'ano', chave: '7', publico: 'geral', aprovado: true, publicado: true,
  fonte: 'Amostra sintética', pagina: 1, versao: 2, resumo: 'Resumo', texto: 'Texto anterior',
};
function ler(catalogo: RevisaoCiclo[]) {
  const r = retratoCiclo('1990-10-15', '2026-10-14', catalogo, [5, 6]);
  if (!r.textos) throw new Error('Referência inválida');
  return r;
}

it('congela por módulo e revisão, sem consultar outra vez para reabrir a mesma geração', () => {
  const catalogo: RevisaoCiclo[] = [
    { ...base, publicado: false, versao: 1 }, { ...base },
    { ...base, modulo: 'mes', chave: '8' }, { ...base, modulo: 'dia', chave: '4' },
    { ...base, modulo: 'dias_favoraveis', chave: 'geral' },
  ];
  const anterior = ler(catalogo);
  assert.deepEqual(Object.values(anterior.textos).map(t => t?.versao), [2, 2, 2, 2]);
  assert.deepEqual(anterior.dias, [5, 6, 12, 17, 23, 28]);
  Object.assign(catalogo[1], { versao: 3, texto: 'Texto novo' });
  assert.equal(ler(catalogo).textos.ano?.texto, 'Texto novo');
  assert.equal(anterior.textos.ano?.texto, 'Texto anterior');
  assert.equal(anterior.textos.ano?.versao, 2);
});

it('omite fonte ausente, revisão ambígua ou não aprovada e par não fornecido', () => {
  for (const linhas of [[base, base], [{ ...base, fonte: '' }], [{ ...base, aprovado: false }],
    [{ ...base, pagina: 0 }], [{ ...base, publicado: false }]]) {
    assert.equal(ler(linhas).textos.ano, null);
  }
  assert.equal(retratoCiclo('1990-10-15', '2026-10-14', []).dias, undefined);
});
