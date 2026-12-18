import type { AvaliacaoCandidato } from '../../backend/numerology/products/shared/avaliar-candidato';

type LeituraNumerica = Pick<AvaliacaoCandidato, 'tendenciasOcultas' | 'debitosCarmicos'>;

/** Apresentação dos resultados existentes; não calcula nem altera a avaliação. */
export function leituraComplementarBebe(av: LeituraNumerica, prevista: boolean) {
  const tendencias = av.tendenciasOcultas.map(({ numero, frequencia }) => `número ${numero} (${frequencia} aparições)`);
  const debitos = av.debitosCarmicos.map(({ numero, fontesNome, fontesData }) => {
    const fontes = [
      ...fontesNome.map(fonte => fonte === 'expressao' ? 'Expressão' : 'Motivação'),
      ...fontesData.map(fonte => fonte === 'destino' ? 'Destino' : prevista ? 'dia previsto' : 'dia de nascimento'),
    ];
    return `${numero} (${fontes.join(' e ')})`;
  });
  return {
    tendencias: tendencias.length
      ? `${tendencias.join('; ')}. São números que aparecem quatro vezes ou mais nas letras do nome.`
      : 'Nenhum número aparece quatro vezes ou mais nas letras do nome.',
    debitos: debitos.length
      ? `${debitos.join('; ')}. As marcas da data não mudam ao trocar o nome.`
      : 'Nenhum débito apareceu nesta leitura.',
  };
}

/** Explica a lição 9 só quando ela já foi identificada no cálculo do nome. */
export function explicacaoLicao9Bebe(licoes: readonly { numero: number }[]): string | null {
  return licoes.some(({ numero }) => numero === 9)
    ? 'Na leitura simbólica, a lição 9 convida a cultivar compaixão e solidariedade. Na rotina da família, isso pode aparecer em gestos simples, como ouvir com atenção e ajudar alguém.'
    : null;
}
