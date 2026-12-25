// Adaptador exclusivo do ensaio de integração, sem rota no app.
import { reviewProfile, type Profile } from '../../src/backend/account/profile';
import { resolveEntry, type Scope, type Source } from '../../src/backend/account/access';
import { calcularCurso } from '../../src/backend/numerology/motor-curso';
import { concluirEnsaio, type Pedido } from '../../src/backend/mapa/conclusao';
import { renderizar } from './documento';
import { validar } from './snapshot';

export const referencia = '2026-10-14';

export async function permite(scope: Scope, fonte: Source, versao: number, vista: 'chapter' | 'pdf') {
  const target = { product: 'mapa', edition: 'exemplo-' + versao, view: vista } as const;
  const acesso = await resolveEntry(scope, fonte, { kind: 'link', target },
    Date.parse(referencia + 'T12:00Z'), { enabled: true });
  return acesso.destination === target;
}

export async function preparar(pedido: Pedido, scope: Scope, perfil: Profile) {
  const revisao = await reviewProfile(scope, async () => ({ profile: perfil, lead: null }), { kind: 'open' });
  if (!revisao?.mapa || revisao.conflict || scope.ownerId !== pedido.titular) throw new Error('Base indisponível');
  const { birth_name: nomeNascimento, birth_date: nascimento } = revisao.mapa;
  const dados = calcularCurso({ contexto: 'mapa', modelo: 'pessoal', referencia, nomeNascimento, nascimento });
  if (dados.contexto !== 'mapa' || !dados.motivacao || dados.ciclo.status !== 'calculado')
    throw new Error('Método pendente');

  // Valores 4 e 12 são os dublês de conclusao.test.ts, sem atribuição metodológica.
  // "aprovado" atua apenas no contrato sintético. Não há acesso à curadoria.
  const valores = [dados.expressao.numero, 4, 12, dados.ciclo.mesPessoal];
  const pacote = {
    referencia, metodo: dados.metodo,
    trechos: ['expressao', 'tensao_vibracional', 'arcano', 'mes_pessoal'].map((tema, i) => ({
      tema, valor: valores[i], revisao: 2, aprovado: true, texto: 'Exemplo fictício.',
    })),
  };
  // Prévia descartável. O resultado só chega ao repositório PostgreSQL na confirmação.
  const retrato = await concluirEnsaio(pedido, {
    obterOuCriar: (_, criar) => criar(pacote),
  }, async fatos => ({
    referencias: fatos.map(({ tema, valor }) => ({ tema, valor })),
    paragrafos: [
      'Expressão ' + valores[0] + '. Exemplo fictício.',
      'Compare essa força com a Tensão Vibracional 4. Exemplo fictício.',
      'Arcano 12. Exemplo fictício. Mês Pessoal ' + valores[3] + '. Exemplo fictício.',
      'Anote um exemplo concreto dessa combinação e retome a observação no fim da semana.',
    ],
  }), 1000);
  if (retrato.origem !== 'simulado') throw new Error('Projeção indisponível');

  const snapshot = validar({
    tipo: 'amostra-natal-v1', motor: 'fictício', modelo: 'NM-1', textos: 2,
    versao: pedido.versao, nomeNascimento, nascimento, referencia,
    capitulos: Object.entries({
      Motivação: dados.motivacao.numero, Expressão: dados.expressao.numero, Destino: dados.destino,
    }).map(([titulo, numero]) => ({ titulo, numero, resumo: 'Texto fictício de demonstração.', leitura: null })),
    conclusao: { versao: retrato.versao, origem: retrato.origem, paragrafos: retrato.paragrafos },
  });
  return { pedido, snapshot, retrato, ...await renderizar(snapshot) };
}
