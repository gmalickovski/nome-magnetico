import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ACENTOS_SUGESTAO_LOWER, acentosParaLetra, acentosParaLetraEmPares } from './acentos-sugestao.ts';
import { calcularTodosTriangulos, detectarBloqueios } from './triangle.ts';
import { gerarCandidatosHarmonizacao } from './harmonization.ts';
import { NIVEL_SEVERO_MIN, analisarNomesSocial, classificarGrafia, gerarCandidatosComNivel } from './products/nome-social.ts';
import { comAcento, gerarCandidatosProximos, variacoesComAcento } from './products/nome-artistico/proximos.ts';
import { gerarNomesArtisticos } from './products/nome-artistico/index.ts';

/** DEV-385 · os três caminhos testam a mesma lista de acentos, com grave e trema. */

const DATA = '14/02/1990';
const livre = (n: string) => detectarBloqueios(calcularTodosTriangulos(n, DATA)).length === 0;
const GRAVE = /[àèìòù]/;
const TREMA = /[äëïöü]/;

describe('DEV-385 · lista única de acentos', () => {
  it('tem agudo, til, circunflexo, grave e trema, e deixa anel e apóstrofo de fora', () => {
    const todos = Object.values(ACENTOS_SUGESTAO_LOWER).flat().join('');
    for (const ac of ['á', 'ã', 'à', 'ä', 'é', 'ê', 'è', 'ë', 'í', 'ì', 'ï', 'ó', 'ô', 'õ', 'ò', 'ö', 'ú', 'ù', 'ü']) {
      assert.ok(todos.includes(ac), ac);
    }
    assert.ok(!todos.includes('å'));
    assert.ok(!todos.includes("'"));
  });

  it('formas naturais vêm antes de grave e trema', () => {
    assert.deepEqual([...acentosParaLetra('a')], ['á', 'ã', 'à', 'ä']);
    assert.deepEqual([...acentosParaLetra('A')], ['Á', 'Ã', 'À', 'Ä']);
    assert.deepEqual([...acentosParaLetra('b')], []);
  });

  it('em pares só entram as formas naturais', () => {
    assert.deepEqual([...acentosParaLetraEmPares('u')], ['ú']);
    assert.deepEqual([...acentosParaLetraEmPares('o')], ['ó', 'ô', 'õ']);
  });
});

describe('DEV-385 · dia a dia', () => {
  it('grave e trema ficam fora das etapas normais e entram na reserva final', () => {
    const normais = gerarCandidatosComNivel('Ana Silva').map((c) => c.nome);
    assert.ok(normais.every((n) => !GRAVE.test(n) && !TREMA.test(n)));
    const reserva = gerarCandidatosComNivel('Ana Silva', true).filter((c) => GRAVE.test(c.nome) || TREMA.test(c.nome));
    assert.ok(reserva.length > 0);
    assert.ok(reserva.every((c) => c.nivel >= NIVEL_SEVERO_MIN));
  });

  it('o gerador do Nome Social oferece grave e trema', () => {
    const nomes = gerarCandidatosComNivel('Ana Silva', true).map((c) => c.nome);
    assert.ok(nomes.some((n) => GRAVE.test(n)), 'grave');
    assert.ok(nomes.some((n) => TREMA.test(n)), 'trema');
  });

  it('um acento de grave que deixa o nome livre de bloqueio é sugerido', () => {
    const nome = 'Larissa Barbosa Oliveira';
    assert.equal(livre(nome), false);
    const comGraveLivre = gerarCandidatosComNivel(nome, true).map((c) => c.nome).filter((n) => GRAVE.test(n) && livre(n));
    assert.ok(comGraveLivre.length > 0);
  });

  it('quando as formas naturais não bastam, o motor sugere grave ou trema sem bloqueio', () => {
    const r = analisarNomesSocial([], 'Ana Luz', DATA);
    const comGrave = r.nomesCandidatos.filter((c) => GRAVE.test(c.nomeCompleto) || TREMA.test(c.nomeCompleto));
    assert.ok(comGrave.length > 0, 'esperava sugestão com grave ou trema');
    assert.ok(comGrave.some((c) => livre(c.nomeCompleto)), 'sem bloqueio');
    assert.ok(r.nomesCandidatos.some((c) => c.nomeCompleto === 'Anà Luz'));
  });

  it('a harmonização por acento também testa grave e trema', () => {
    const nomes = gerarCandidatosHarmonizacao('Ana Silva');
    assert.ok(nomes.some((n) => GRAVE.test(n)));
    assert.ok(nomes.some((n) => TREMA.test(n)));
    assert.ok(nomes.every((n) => !n.normalize('NFD').includes('̊')), 'nunca anel');
  });

  it('grafia: grave novo conta como acento', () => {
    assert.equal(classificarGrafia('Anà Silva', 'Ana Silva'), 'natural');
    assert.equal(classificarGrafia('Aná Silva', 'Ana Silva'), 'natural');
    assert.equal(classificarGrafia('Ànà Silva', 'Ana Silva'), 'proibida');
  });
});

describe('DEV-385 · artístico', () => {
  it('variações de acento cobrem a lista inteira, agudo primeiro', () => {
    const v = variacoesComAcento('Lari');
    assert.equal(v[0], 'Lári');
    assert.equal(comAcento('Lari'), 'Lári');
    assert.ok(v.some((x) => GRAVE.test(x)));
    assert.ok(v.some((x) => TREMA.test(x)));
    assert.deepEqual(variacoesComAcento('Krl'), []);
  });

  it('acento entra como reserva e "Prefiro sem acento" continua respeitado', () => {
    const com = gerarCandidatosProximos('Larissa de Macedo Machado').filter((c) => c.tecnica === 'acento');
    assert.ok(com.some((c) => GRAVE.test(c.nome)));
    const sem = gerarCandidatosProximos('Larissa de Macedo Machado', { semAcento: true });
    assert.ok(sem.every((c) => c.tecnica !== 'acento'));
  });

  it('o motor artístico segue sem anel e com nome ofertável', () => {
    const r = gerarNomesArtisticos({ nomeNascimento: 'Larissa de Macedo Machado', dataNascimento: '30/03/1993', perfil: {} });
    for (const s of [...r.proximos, ...r.novos]) assert.ok(!s.nomeCompleto.normalize('NFD').includes('̊'));
  });
});
