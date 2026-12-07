import type { TecnicaProxima } from '../backend/numerology/products/nome-artistico/proximos';

const rotulos: Record<TecnicaProxima, string> = {
  prenome: 'Prenome isolado',
  sobrenome: 'Sobrenome como nome artístico',
  prenome_sobrenome: 'Primeiro nome e sobrenome',
  apelido: 'Apelido',
  apelido_sobrenome: 'Apelido e sobrenome',
  grafia: 'Grafia artística',
  acento: 'Variação de acento',
};

/** Registros antigos podem não guardar a técnica. */
export function rotuloTecnicaProxima(tecnica?: string): string | undefined {
  return tecnica && Object.hasOwn(rotulos, tecnica) ? rotulos[tecnica as TecnicaProxima] : undefined;
}
