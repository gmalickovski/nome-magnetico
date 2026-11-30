/**
 * O chat grava a análise do bebê como `nome_social` e marca o caminho em
 * `frequencias_numeros.perfilChat.motivo`. As telas que listam análises usam esta função para
 * nunca mostrar leitura de adulto num nome de bebê.
 */

import type { EntradaMapaBebe } from '../interactive-engine/ramos/bebe-mapa';

export function perfilBebeSalvo(frequenciasNumeros: unknown): EntradaMapaBebe | null {
  const perfil = (frequenciasNumeros as { perfilChat?: unknown } | null | undefined)?.perfilChat as
    | (EntradaMapaBebe & { motivo?: unknown })
    | null
    | undefined;
  return perfil?.motivo === 'bebe' ? perfil : null;
}
