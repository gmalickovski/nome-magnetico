import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ACENTOS_SUGESTAO_LOWER, acentosParaLetra, acentosParaLetraEmPares } from './acentos-sugestao.ts';
import { calcularTodosTriangulos, detectarBloqueios } from './triangle.ts';
import { gerarCandidatosHarmonizacao } from './harmonization.ts';
import { analisarNomesSocial, classificarGrafia, gerarCandidatosComNivel } from './products/nome-social.ts';
import { comAcento, gerarCandidatosProximos, variacoesComAcento } from './products/nome-artistico/proximos.ts';
import { custoAcentoPalavra, indiceVogalTonica, temAcentoForaDoPortugues } from './distorcao-acento.ts';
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
  it('grave e trema entram nas etapas normais, depois das formas que distorcem menos', () => {
    const nivel = (n: string) => gerarCandidatosComNivel('Ana Silva').find((c) => c.nome === n)?.nivel;
    const [tonicoAgudo, foraTonica, tonicoGrave, foraTonicaGrave, foraTonicaTrema] = [
      'Ána Silva',
      'Aná Silva',
      'Àna Silva',
      'Anà Silva',
      'Anä Silva',
    ].map(nivel);
    for (const n of [tonicoAgudo, foraTonica, tonicoGrave, foraTonicaGrave, foraTonicaTrema]) assert.ok(n !== undefined);
    assert.ok(tonicoAgudo! < foraTonica!, 'agudo na tônica antes do agudo fora dela');
    assert.ok(foraTonica! < tonicoGrave!, 'agudo fora da tônica antes de grave na tônica');
    assert.ok(tonicoGrave! < foraTonicaGrave!, 'grave na tônica antes de grave fora dela');
    assert.ok(foraTonicaGrave! < foraTonicaTrema!, 'grave antes de trema');
    assert.ok(foraTonicaTrema! < 100, 'continua nas etapas normais');
  });

  it('um acento de grave que deixa o nome livre de bloqueio é sugerido', () => {
    const nome = 'Larissa Barbosa Oliveira';
    assert.equal(livre(nome), false);
    const comGraveLivre = gerarCandidatosComNivel(nome).map((c) => c.nome).filter((n) => GRAVE.test(n) && livre(n));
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
    assert.ok(nomes.some((n) => n.includes('â')), 'o â do legado continua');
    assert.ok(nomes.every((n) => !n.normalize('NFD').includes('̊')), 'nunca anel');
  });

  it('grafia: grave novo conta como acento', () => {
    assert.equal(classificarGrafia('Aná Silva', 'Ana Silva'), 'natural');
    // Grave e trema são válidos, mas só viram Principal quando não há opção natural.
    assert.equal(classificarGrafia('Anà Silva', 'Ana Silva'), 'artificial');
    assert.equal(classificarGrafia('Anä Silva', 'Ana Silva'), 'artificial');
    assert.equal(classificarGrafia('Ànà Silva', 'Ana Silva'), 'proibida');
  });
});

describe('DEV-385 · artístico', () => {
  it('variações de acento cobrem a lista inteira, agudo primeiro', () => {
    const v = variacoesComAcento('Lari');
    assert.equal(v[0], 'Larí', 'Lari é oxítona: o agudo na tônica distorce menos');
    assert.equal(comAcento('Lari'), 'Larí');
    assert.ok(v.indexOf('Lári') < v.findIndex((x) => GRAVE.test(x)), 'natural antes de grave');
    assert.ok(v.findIndex((x) => GRAVE.test(x)) < v.findIndex((x) => TREMA.test(x)), 'grave antes de trema');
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

describe('DEV-385 · custo de distorção do acento', () => {
  it('acha a vogal tônica no português', () => {
    const tonica = (p: string) => p[indiceVogalTonica(p)];
    assert.equal(tonica('Paula'), 'a');
    assert.equal(indiceVogalTonica('Paula'), 1);
    assert.equal(indiceVogalTonica('Ferreira'), 4);
    assert.equal(indiceVogalTonica('Martins'), 4);
    assert.equal(indiceVogalTonica('Maria'), 3, 'hiato -ia: tônica no i');
    assert.equal(indiceVogalTonica('Daniel'), 4);
    assert.equal(indiceVogalTonica('Silva'), 1);
    assert.equal(indiceVogalTonica('Málicko'), 1, 'acento existente manda');
    assert.equal(indiceVogalTonica('Malickovski'), 6, '-ski é paroxítona');
  });

  it('agudo na tônica custa 0; fora dela 1; grave 2; trema 3; mais 1 fora da tônica', () => {
    assert.equal(custoAcentoPalavra('Paula', 'Páula'), 0);
    assert.equal(custoAcentoPalavra('Paula', 'Paulá'), 1);
    assert.equal(custoAcentoPalavra('Paula', 'Pàula'), 2);
    assert.equal(custoAcentoPalavra('Paula', 'Paulà'), 3);
    assert.equal(custoAcentoPalavra('Lari', 'Larï'), 3);
    assert.equal(custoAcentoPalavra('Paula', 'Paula'), 0);
  });

  it('o til nasaliza e soma 1 de fonética', () => {
    assert.equal(custoAcentoPalavra('Rocha', 'Rochã'), 2);
    assert.equal(custoAcentoPalavra('Ana', 'Anã'), 2);
  });

  it('só grave e trema contam como fora do português', () => {
    assert.equal(temAcentoForaDoPortugues('Paula', 'Pàula'), true);
    assert.equal(temAcentoForaDoPortugues('Paula', 'Páula'), false);
    assert.equal(temAcentoForaDoPortugues('Rocha', 'Rochã'), false);
    assert.equal(temAcentoForaDoPortugues('Lari', 'Larï'), true);
  });
});
