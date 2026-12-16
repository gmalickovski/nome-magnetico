import { calcularDiasFavoraveis, calcularMeuCiclo } from './meu-ciclo';
import { calcularExpressao } from './numbers';

export const FUSO_MEU_CICLO = 'America/Sao_Paulo';

/** Chave civil compartilhável com a leitura e, futuramente, a métrica de retorno. */
export function obterDataCivilMeuCiclo(instante: Date) {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: FUSO_MEU_CICLO, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(instante);
  const valor = (tipo: string) => partes.find(parte => parte.type === tipo)!.value;
  const chaveMes = `${valor('year')}-${valor('month')}`;
  return { chaveMes, dataCivil: `${chaveMes}-${valor('day')}` };
}

const nomesFicticios = [
  { id: 'nascimento', tipo: 'Nome de nascimento', nome: 'Lia Vale' },
  { id: 'harmonizado', tipo: 'Nome harmonizado', nome: 'Lia do Vale' },
  { id: 'artistico', tipo: 'Nome artístico', nome: 'Lia Lume' },
];

export function montarPreviaMeuCiclo(caso: string | null, instante: Date) {
  const { chaveMes, dataCivil } = obterDataCivilMeuCiclo(instante);
  const tituloMes = new Intl.DateTimeFormat('pt-BR', {
    timeZone: FUSO_MEU_CICLO, year: 'numeric', month: 'long',
  }).format(instante);
  if (caso === 'sem-analise') {
    return { perfil: 'sem-analise', chaveMes, tituloMes } as const;
  }
  const perfil = caso === 'gratuita' || caso === 'bissexto' ? caso : 'harmonizacao';
  const nomes = perfil === 'harmonizacao' ? nomesFicticios : nomesFicticios.slice(0, 1);
  const ciclo = calcularMeuCiclo(perfil === 'bissexto' ? '2000-02-29' : '1990-01-01', dataCivil);
  const calendario = perfil === 'harmonizacao'
    ? { status: 'amostra_ficticia', dias: calcularDiasFavoraveis(dataCivil, [1, 7]).dias } as const
    : { status: 'catalogo_pendente' } as const;
  return {
    perfil, chaveMes, tituloMes, ciclo, calendario,
    nomes: nomes.map((item) => ({ ...item, expressao: calcularExpressao(item.nome) })),
    idInicial: perfil === 'harmonizacao' ? 'harmonizado' : 'nascimento',
  } as const;
}
