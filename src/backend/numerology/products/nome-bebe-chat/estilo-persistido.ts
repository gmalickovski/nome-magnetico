import { createHmac, timingSafeEqual } from 'node:crypto';
import type { z } from 'zod';
import type { NomesBebePersistidos, perfilChatSchema } from '../../../../shared/chat-analysis-persist';
import type { AderenciaEstiloBebe } from '../../../../shared/nome-bebe/estilo-curadoria';
import { resolveManualNameSessionSecret } from '../../manual-name-session';
import { chaveNomeNaJanela as chave } from './comparacao-janela';

interface ContextoEstilo { data: string; sexo: string; estilos: readonly string[]; sobrenomes: readonly string[] }
interface NomeComGrupo { nome: string; grupo: string }

export function assinarEstiloBebe(c: ContextoEstilo, n: NomeComGrupo, valor: AderenciaEstiloBebe): string {
  const message = JSON.stringify(['nm:bebe:curadoria-estilo:v1', c.data, c.sexo,
    [...c.estilos].sort(), c.sobrenomes.map(chave), chave(n.nome), n.grupo, valor]);
  const mac = createHmac('sha256', resolveManualNameSessionSecret()).update(message).digest('hex');
  return `${valor}.${mac}`;
}

export function verificarEstiloBebe(
  nomes: NomesBebePersistidos | undefined,
  perfil: z.infer<typeof perfilChatSchema> | undefined,
  manuais: readonly string[],
): NomesBebePersistidos | undefined {
  if (!nomes) return undefined;
  const familia = new Set([...nomes.seusNomes.map(n => n.nome), ...manuais].map(chave));
  const p = perfil;
  const contexto = p?.motivo === 'bebe' && p.bebeSituacao === 'nao_nasceu' && p.bebeDataTipo === 'prevista' &&
    p.bebeData && p.bebeSexo && p.bebeEstilos?.length && nomes.janela?.centro === p.bebeData && nomes.janela.dias === 29
    ? { data: p.bebeData, sexo: p.bebeSexo, estilos: p.bebeEstilos, sobrenomes: p.bebeSobrenomes ?? [] }
    : null;
  const semProva = ({ aderenciaEstilo: _, provaEstilo: __, ...item }: NomesBebePersistidos['seusNomes'][number]) => item;
  return {
    ...nomes, seusNomes: nomes.seusNomes.map(semProva),
    sugestoes: nomes.sugestoes.map(raw => {
      const item = semProva(raw);
      if (!contexto || familia.has(chave(item.nome)) || item.grupo === 'seu' || item.grupo === 'harmonizado') return item;
      const valor = raw.provaEstilo?.match(/^(total|parcial|fora)\.[0-9a-f]{64}$/)?.[1] as AderenciaEstiloBebe | undefined;
      if (!valor || !raw.provaEstilo) return item;
      const assinatura = assinarEstiloBebe(contexto, item, valor);
      return timingSafeEqual(Buffer.from(raw.provaEstilo), Buffer.from(assinatura)) ? { ...item, aderenciaEstilo: valor } : item;
    }),
  };
}
