// Adaptador exclusivo do ensaio de integração, sem rota no app.
import { reviewProfile, type Profile } from '../../src/backend/account/profile';
import { resolveEntry, type Scope, type Source } from '../../src/backend/account/access';
import { calcularCurso } from '../../src/backend/numerology/motor-curso';
import { concluirEnsaio, type Pedido, type Retrato } from '../../src/backend/mapa/conclusao';
import { renderizar } from './documento';
import { validar, type Snapshot } from './snapshot';

export const referencia = '2026-10-14';

export async function permite(scope: Scope, fonte: Source, versao: number, vista: 'chapter' | 'pdf') {
  const target = { product: 'mapa', edition: 'exemplo-' + versao, view: vista } as const;
  const acesso = await resolveEntry(scope, fonte, { kind: 'link', target },
    Date.parse(referencia + 'T12:00Z'), { enabled: true });
  return acesso.destination === target;
}

// Lista positiva. Nem o pacote nem os campos operacionais entram no leitor.
export function projetarConclusao({ versao, origem, paragrafos }: Retrato): Snapshot['conclusao'] {
  return Object.freeze({ versao, origem, paragrafos: Object.freeze([...paragrafos]) });
}

type Cenario = 'curto' | 'timeout' | 'longo664' | 'longo665';
export async function preparar(pedido: Pedido, scope: Scope, perfil: Profile,
  cenario: Cenario, aoSimular: () => void) {
  const revisao = await reviewProfile(scope, async () => ({ profile: perfil, lead: null }), { kind: 'open' });
  if (!revisao?.mapa || revisao.conflict || scope.ownerId !== pedido.titular) throw new Error('Base indisponível');
  const { birth_name: nomeNascimento, birth_date: nascimento } = revisao.mapa;
  const dados = calcularCurso({ contexto: 'mapa', modelo: 'pessoal', referencia, nomeNascimento, nascimento });
  if (dados.contexto !== 'mapa' || !dados.motivacao || dados.ciclo.status !== 'calculado')
    throw new Error('Método pendente');

  // Valores 4 e 12 são os dublês de conclusao.test.ts, sem atribuição metodológica.
  // "aprovado" atua apenas no contrato sintético. Não há acesso à curadoria.
  const valores = [dados.expressao.numero, 4, 12, dados.ciclo.mesPessoal];
  // Com o arcano de dois dígitos do #384, os separadores ocupam 27 caracteres.
  const longo = cenario === 'longo664' || cenario === 'longo665';
  const frase = 'Exemplo fictício. ';
  const trecho = (n: number) => frase.repeat(17) + 'a'.repeat(n - 17 * frase.length);
  const arcano = longo ? trecho(cenario === 'longo664' ? 318 : 319) : frase.trim();
  const mes = longo ? trecho(319) : frase.trim();
  const pacote = {
    referencia, metodo: dados.metodo,
    trechos: ['expressao', 'tensao_vibracional', 'arcano', 'mes_pessoal'].map((tema, i) => ({
      tema, valor: valores[i], revisao: 2, aprovado: true, texto: [frase.trim(), frase.trim(), arcano, mes][i],
    })),
  };
  // Prévia descartável. O resultado só chega ao repositório PostgreSQL na confirmação.
  const retrato = await concluirEnsaio(pedido, {
    obterOuCriar: (_, criar) => criar(pacote),
  }, async fatos => {
    aoSimular();
    if (cenario === 'timeout') return new Promise<never>(() => {});
    return {
      referencias: fatos.map(({ tema, valor }) => ({ tema, valor })),
      paragrafos: [
        'Expressão ' + valores[0] + '. Exemplo fictício.',
        'Compare essa força com a Tensão Vibracional 4. Exemplo fictício.',
        'Arcano 12. ' + arcano + ' Mês Pessoal ' + valores[3] + '. ' + mes,
        'Anote um exemplo concreto dessa combinação e retome a observação no fim da semana.',
      ],
    };
  }, cenario === 'timeout' ? 10 : 1000);

  const snapshot = validar({
    tipo: 'amostra-natal-v1', motor: 'fictício', modelo: 'NM-1', textos: 2,
    versao: pedido.versao, nomeNascimento, nascimento, referencia,
    capitulos: Object.entries({
      Motivação: dados.motivacao.numero, Expressão: dados.expressao.numero, Destino: dados.destino,
    }).map(([titulo, numero]) => ({ titulo, numero, resumo: 'Texto fictício de demonstração.', leitura: null })),
    conclusao: projetarConclusao(retrato),
  });
  return { pedido, snapshot, retrato, ...await renderizar(snapshot) };
}
