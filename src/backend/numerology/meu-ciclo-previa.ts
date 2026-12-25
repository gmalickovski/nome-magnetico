import { calcularCurso } from './motor-curso';
import { lerCalendarioFavoravel, type FontePrivadaDiasFavoraveis } from './meu-ciclo-calendario';
import { FUSO_MEU_CICLO, obterDataCivilMeuCiclo } from '../../shared/ciclo-fixture';
export { obterDataCivilMeuCiclo } from '../../shared/ciclo-fixture';

const nomesFicticios = [
  { id: 'harmonizado', tipo: 'Adotado', nome: 'Lia do Vale', expressao: 3 },
  { id: 'atual', tipo: 'Atual', nome: 'Lia Lume', expressao: 7 },
  { id: 'nascimento', tipo: 'Nascimento', nome: 'Lia Vale', expressao: 5 },
];

export async function montarPreviaMeuCiclo(
  caso: string | null,
  instante: Date,
  fonte: FontePrivadaDiasFavoraveis,
) {
  const { chaveMes, dataCivil } = obterDataCivilMeuCiclo(instante);
  const tituloMes = new Intl.DateTimeFormat('pt-BR', {
    timeZone: FUSO_MEU_CICLO, year: 'numeric', month: 'long',
  }).format(instante);
  if (caso === 'sem-analise') {
    return { perfil: 'sem-analise', chaveMes, tituloMes } as const;
  }
  const perfil = caso === 'gratuita' || caso === 'bissexto' ? caso : 'harmonizacao';
  const nomes = nomesFicticios.slice(perfil !== 'harmonizacao' ? 2 : caso === 'atual' ? 1 : 0);
  const nascimento = perfil === 'bissexto' ? '2000-02-29'
    : caso === 'janeiro' ? '1990-01-05' : caso === 'outubro' ? '1990-10-15' : '1990-01-01';
  const { ciclo } = calcularCurso({ contexto: 'ciclo', nascimento, referencia: dataCivil });
  const catalogo = perfil === 'harmonizacao'
    ? await lerCalendarioFavoravel(nascimento, dataCivil, fonte)
    : null;
  const calendario = catalogo?.status === 'disponivel'
    ? { status: 'amostra_ficticia', dias: catalogo.dias } as const
    : { status: 'catalogo_pendente' } as const;
  return {
    perfil, chaveMes, tituloMes, dataCivil, ciclo, calendario,
    // O contrato do motor só recebe nome de nascimento no Mapa. Não enviar pseudônimos
    // nesse campo. Marcadores sintéticos de Expressão exercitam apenas a troca visual.
    nomes, idInicial: nomes[0].id,
  } as const;
}
