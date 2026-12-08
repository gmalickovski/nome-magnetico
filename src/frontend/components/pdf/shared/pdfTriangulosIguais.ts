import { reduzirNumero } from '../../../../backend/numerology/core';
import type { TodosTriangulos } from '../../../../backend/numerology/triangle';

export const DIMENSOES_COMPLEMENTARES = ['pessoal', 'social', 'destino'] as const;
type Dimensao = typeof DIMENSOES_COMPLEMENTARES[number];
const nomes = { pessoal: 'Pessoal', social: 'Social', destino: 'do Destino', vida: 'da Vida' };

export const DIMENSAO_TITULO = {
  pessoal: 'Triângulo Pessoal',
  social: 'Triângulo Social',
  destino: 'Triângulo do Destino',
};

export function agruparTriangulosComplementares(triangulos: TodosTriangulos, dataNascimento: string) {
  const grupos = new Map<string, Dimensao[]>();
  const vida = JSON.stringify(triangulos.vida.linhas);
  const data = dataNascimento.replace(/\D/g, '');
  const dia = reduzirNumero(Number(data.slice(0, 2)), false);
  const mes = reduzirNumero(Number(data.slice(2, 4)), false);
  for (const dimensao of DIMENSOES_COMPLEMENTARES) {
    const linhas = triangulos[dimensao].linhas;
    const chave = linhas.length ? JSON.stringify(linhas) : dimensao;
    const grupo = grupos.get(chave) ?? [];
    grupo.push(dimensao);
    grupos.set(chave, grupo);
  }

  return [...grupos].map(([chave, dimensoesDoGrupo]) => {
    const [primeira, ...outras] = dimensoesDoGrupo as [Dimensao, ...Dimensao[]];
    const coincideVida = chave === vida;
    const rotulos = [...dimensoesDoGrupo, ...(coincideVida ? ['vida' as const] : [])].map((dimensao) => nomes[dimensao]);
    const titulo = rotulos.length === 1
      ? `Triângulo ${rotulos[0]}`
      : `Triângulos ${rotulos.slice(0, -1).join(', ')} e ${rotulos.at(-1)}`;
    const motivo = rotulos.length === 2 && primeira === 'pessoal' && outras[0] === 'social' && dia === mes && dia > 0
      ? ', porque o dia e o mês de nascimento reduzem ao mesmo valor'
      : '';
    return {
      primeira, dimensoes: dimensoesDoGrupo, titulo, coincideVida,
      coincidencia: rotulos.length > 1 ? `Neste nome, estes triângulos têm os mesmos números${motivo}. Por isso, compartilham o diagrama e o arcano.` : null,
    };
  });
}
