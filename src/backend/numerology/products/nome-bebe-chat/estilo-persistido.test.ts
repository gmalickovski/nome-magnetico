import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gerarNomesBebe, type NomeBebeSugerido } from './index';
import { assinarEstiloBebe, verificarEstiloBebe } from './estilo-persistido';
import { nomesSalvosNaJanela } from './comparacao-janela';
import { gerarJanelaDatas } from './janela';

test('verifica primeira e próxima rodada no motor e rejeita status vindo do cliente ou de nomes manuais', () => {
  const entrada = { sexo: 'menina', modoData: 'janela', sobrenomes: ['Santos'],
    data: '15/06/2027', estilos: ['biblico','moderno'] } as const;
  const opts = { ...entrada, sobrenomes: [...entrada.sobrenomes], estilos: [...entrada.estilos] };
  const primeira = gerarNomesBebe(opts).sugestoes.slice(0,3);
  const depois = gerarNomesBebe({ ...opts, excluir: primeira.map(n => n.nomeCompleto) }).sugestoes.slice(0,3);
  assert.equal(primeira.length, 3);
  assert.equal(depois.length, 3);
  function snapshot(n: NomeBebeSugerido) {
    assert.ok(n.aderenciaEstilo);
    const item = { nome:n.nomeCompleto, nota:n.score, expressao:n.expressao, bloqueios:[], grupo:n.grupo };
    return { ...item, aderenciaEstilo: 'fora' as const, provaEstilo: assinarEstiloBebe(opts, item, n.aderenciaEstilo!) };
  }
  const perfil = { motivo: 'bebe', bebeSituacao: 'nao_nasceu', bebeDataTipo: 'prevista', bebeSexo: 'menina',
    bebeData: entrada.data, bebeSobrenomes: opts.sobrenomes, bebeEstilos: ['biblico','moderno'] as ('biblico'|'moderno')[] } as const;
  const manual = { ...snapshot(primeira[0]!), nome:'Teste Manual Santos', grupo:'seu' as const };
  const payload = { seusNomes:[manual], sugestoes:[...primeira,...depois].map(snapshot),
    escolhido:primeira[0]!.nomeCompleto, janela:{ centro:entrada.data, dias:29 } };
  const resultado = verificarEstiloBebe(payload, perfil, [primeira[0]!.nomeCompleto])!;
  assert.equal(resultado.seusNomes[0]!.aderenciaEstilo, undefined);
  assert.equal(resultado.sugestoes[0]!.aderenciaEstilo, undefined);
  for (const linha of resultado.sugestoes.slice(1,3)) {
    assert.equal(linha.aderenciaEstilo, primeira.find(n => n.nomeCompleto === linha.nome)?.aderenciaEstilo);
  }
  for (const linha of resultado.sugestoes.slice(3)) {
    assert.equal(linha.aderenciaEstilo, depois.find(n => n.nomeCompleto === linha.nome)?.aderenciaEstilo);
  }
  assert.ok(resultado.sugestoes.every(n => n.provaEstilo === undefined));
  assert.ok(verificarEstiloBebe(payload, {...perfil, bebeSexo:'menino'}, [])!.sugestoes.every(n => !n.aderenciaEstilo));
  const semAssinatura = { ...payload, sugestoes:payload.sugestoes.map(({ provaEstilo: _, ...item }) => item) };
  assert.ok(verificarEstiloBebe(semAssinatura, perfil, [])!.sugestoes.every(n => !n.aderenciaEstilo));
  const adulterado = structuredClone(payload);
  adulterado.sugestoes[0]!.nome = 'Nome Trocado';
  assert.equal(verificarEstiloBebe(adulterado, perfil, [])!.sugestoes[0]!.aderenciaEstilo, undefined);
  const legado = { ...payload, sugestoes:payload.sugestoes.map(({ aderenciaEstilo: _, provaEstilo: __, ...item }) => item) };
  assert.ok(nomesSalvosNaJanela(legado, gerarJanelaDatas(entrada.data)!).every(n => !n.explicacao));
  assert.ok(nomesSalvosNaJanela(resultado, gerarJanelaDatas(entrada.data)!).some(n => n.fonte === 'sistema' && n.explicacao));
});
