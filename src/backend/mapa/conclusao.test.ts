import assert from 'node:assert/strict';
import { it } from 'node:test';
import { concluirEnsaio, type RepositorioConclusao, type Retrato } from './conclusao';

const pedido = { tenant: 'estudio', titular: 'eu', mapa: 'exemplo', versao: 1 };
const pacote = {
  nome: 'Dado excluído', nascimento: '1990-01-01', marca: 'teste',
  metodo: 'fixture', referencia: '2026-12-20',
  trechos: ['expressao', 'tensao_vibracional', 'arcano', 'mes_pessoal'].map((tema, i) => ({
    tema, valor: [8, 4, 12, 9][i], revisao: 2, aprovado: true, texto: 'Texto sintético.',
  })),
};
const valido = {
  referencias: pacote.trechos.map(({ tema, valor }) => ({ tema, valor })),
  paragrafos: [
    'Expressão 8. Texto sintético.',
    'Compare essa força com a Tensão Vibracional 4. Texto sintético.',
    'Arcano 12. Texto sintético. Mês Pessoal 9. Texto sintético.',
    'Anote um exemplo concreto dessa combinação e retome a observação no fim da semana.',
  ],
};

// Dublê somente do ensaio. A reserva entre processos é exercitada no teste PostgreSQL.
function armazenamento(entrada: unknown = pacote): RepositorioConclusao {
  const reservas = new Map<string, Promise<Retrato>>();
  return {
    async obterOuCriar(p, criar) {
      if (p.tenant !== pedido.tenant || p.titular !== pedido.titular || p.mapa !== pedido.mapa) throw new Error('Sem acesso');
      const chave = JSON.stringify([p.mapa, p.versao]);
      if (!reservas.has(chave)) reservas.set(chave, Promise.resolve().then(() => criar(entrada)));
      return structuredClone(await reservas.get(chave)!);
    },
  };
}

it('nega acesso cruzado, projeta fatos e reserva uma vez por revisão', async () => {
  const repo = armazenamento();
  let chamadas = 0;
  const executar = (p = pedido) => concluirEnsaio(p, repo, async fatos => {
    chamadas++;
    assert.deepEqual(fatos, pacote.trechos.map(({ tema, valor, texto }) => ({ tema, valor, texto })));
    return valido;
  }, 100);
  await assert.rejects(executar({ ...pedido, titular: 'outro' }), /Sem acesso/);
  assert.equal(chamadas, 0);
  const [a, b] = await Promise.all([executar(), executar()]);
  assert.equal(a.origem, 'simulado');
  assert.deepEqual(a, b);
  assert.equal(chamadas, 1);
  assert.ok(!('nome' in a.pacote));
  assert.equal((await executar({ ...pedido, versao: 2 })).versao, 2);
  a.paragrafos.length = 0;
  assert.deepEqual(await executar(), b);
  assert.equal(chamadas, 2);
});

it('descarta a resposta inteira por troca de temas, termo indevido, formato, erro ou timeout', async () => {
  const trocada = structuredClone(valido);
  trocada.referencias[0].valor = 4;
  trocada.referencias[1].valor = 8;
  const repo = armazenamento();
  let concluir!: (valor: unknown) => void;
  const tardia = await concluirEnsaio(pedido, repo, () => new Promise(ok => { concluir = ok; }), 5);
  assert.equal(tardia.motivo, 'timeout');
  assert.equal(tardia.paragrafos.length, 4);
  concluir(valido);
  assert.deepEqual(await concluirEnsaio(pedido, repo, async () => valido, 50), tardia);
  for (const resposta of [trocada, {}, ...['Saúde garantida', 'Arcano 44', 'Triângulo da Vida'].map(
    p => ({ ...valido, paragrafos: [...valido.paragrafos.slice(0, 3), p] }))]) {
    const r = await concluirEnsaio(pedido, armazenamento(), async () => resposta, 100);
    assert.equal(r.motivo, 'invalida');
    assert.deepEqual(r.paragrafos, tardia.paragrafos);
  }
  const erro = await concluirEnsaio(pedido, armazenamento(), async () => { throw Error(); }, 100);
  assert.equal(erro.motivo, 'erro');
  assert.deepEqual(erro.paragrafos, tardia.paragrafos);
});

it('recusa pacote sem aprovação antes do simulador', async () => {
  const entrada = structuredClone(pacote);
  entrada.trechos[0].aprovado = false;
  await assert.rejects(concluirEnsaio(pedido, armazenamento(entrada), async () => valido, 100));
});
