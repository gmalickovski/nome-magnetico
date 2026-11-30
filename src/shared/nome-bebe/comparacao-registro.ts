/**
 * Bebê já registrado: frases que dizem, em cada cartão do painel, o que a forma harmonizada
 * muda ou mantém em relação ao nome registrado.
 */

import type { LeituraNomeBebe } from '../interactive-engine/ramos/bebe-mapa';

export interface ComparacaoRegistro {
  arcano: string | null;
  arquetipo: string;
  cores: string;
  convivencia: string;
}

export function compararComRegistro(registro: LeituraNomeBebe, forma: LeituraNomeBebe): ComparacaoRegistro {
  let arcano: string | null = null;
  if (registro.arcano && forma.arcano) {
    arcano =
      registro.arcano.numero === forma.arcano.numero
        ? 'É o mesmo arcano do nome registrado.'
        : `No nome registrado, o arcano é ${registro.arcano.numero} · ${registro.arcano.nome}. Nesta forma ele muda.`;
  }

  const antes = registro.arquetipo;
  const arquetipo =
    antes.expressao === forma.arquetipo.expressao
      ? 'É o mesmo arquétipo do nome registrado.'
      : `No nome registrado: ${antes.nome} (Expressão ${antes.expressao}). Nesta forma o arquétipo muda.`;

  const nomes = (l: LeituraNomeBebe) => l.cores.map((c) => c.nome).join(', ');
  const cores =
    nomes(registro) === nomes(forma)
      ? 'São as mesmas cores do nome registrado.'
      : `No nome registrado: ${nomes(registro)}.`;

  const convivencia =
    antes.expressao === forma.arquetipo.expressao
      ? 'A leitura da família é a mesma do nome registrado.'
      : `No nome registrado, a Expressão é ${antes.expressao}; nesta forma, é ${forma.arquetipo.expressao}.`;

  return { arcano, arquetipo, cores, convivencia };
}
