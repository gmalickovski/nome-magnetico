/**
 * Cliente do caminho do bebê no chat (DEV-326).
 *
 * Tudo que é específico do bebê no front mora aqui, em `ramos/bebe.ts`, em `BabyDataForm` e nas
 * seções do `SuggestionPicker`. O `NomeSocialChat.tsx` só decide quando chamar. Comunicação com o
 * backend somente via fetch para `/api/baby-names`.
 */

import type { CandidateSuggestion } from './chat-types.js';
import { mapCandidate, type ChatCollectState } from './decide-live-bridge.js';
import type { GrupoBebeChat } from '../../../../shared/interactive-engine/ramos/bebe.js';

export const NOTICE_CALCULANDO_NOMES_BEBE = 'Estou calculando os nomes para o bebê...';

export function isRamoBebeCollect(collect: Pick<ChatCollectState, 'motivoHarmonizacao'>): boolean {
  return collect.motivoHarmonizacao === 'bebe';
}

export function buildBabyNamesBody(collect: ChatCollectState, excluir: string[] = [], sugestoesJaVistas = excluir): Record<string, unknown> {
  const registrado = collect.bebeSituacao === 'nasceu_registrado';
  return {
    situacao: collect.bebeSituacao ?? 'nao_nasceu',
    data_tipo: collect.bebeDataTipo ?? undefined,
    data: collect.bebeData ?? '',
    sexo: collect.bebeSexo ?? 'indefinido',
    sobrenomes: registrado ? [] : (collect.bebeSobrenomes ?? []),
    nomes_pais: registrado ? [] : (collect.bebeNomesPais ?? []),
    nome_registrado: registrado ? (collect.bebeNomeRegistrado ?? undefined) : undefined,
    estilos: collect.bebeEstilos?.length ? collect.bebeEstilos : undefined,
    excluir: excluir.length > 0 ? excluir : undefined,
    sugestoes_ja_vistas: excluir.length > 0 ? sugestoesJaVistas : undefined,
  };
}

export interface RawBabyNamesResponse {
  seusNomes?: Array<Record<string, unknown> & { nomeCompleto: string }>;
  sugestoes?: Array<Record<string, unknown> & { nomeCompleto: string }>;
  semSugestoes?: boolean;
  gruposSemSugestoes?: Array<'menina' | 'menino' | 'neutro'>;
  motivoSemSugestoes?: 'sobrenomes_bloqueiam' | 'regras' | 'data_invalida' | null;
  nomesPaisIgnorados?: string[];
  janela?: { dias: number; centro: string } | null;
  /** DEV-359 */
  modoSugestoes?: 'padrao' | 'sobrenomes_reduzidos';
  sobrenomesComSequencia?: Array<{ sobrenome: string; codigos: string[] }>;
  combinacoesLivres?: string[];
  error?: string;
}

export function mapBabyNamesToCandidates(raw: RawBabyNamesResponse): CandidateSuggestion[] {
  return [...(raw.seusNomes ?? []), ...(raw.sugestoes ?? [])].map((r) => ({
    ...mapCandidate(r),
    origem: r.origem === 'manual' ? 'manual' as const : 'gerado' as const,
  }));
}

/** Antes da DEV-505, nomes trazidos pelos pais eram marcados como gerados no rascunho. */
export function normalizarSugestoesBebeSalvas(
  sugestoes: CandidateSuggestion[],
  situacao: string | null | undefined,
): CandidateSuggestion[] {
  if (situacao === 'nasceu_registrado') return sugestoes;
  return sugestoes.map((s) => s.grupoBebe === 'seu' ? { ...s, origem: 'manual' } : s);
}

export function mapManualBabyName(raw: RawBabyNamesResponse): CandidateSuggestion | null {
  const [candidate] = raw.seusNomes ?? [];
  if (!candidate?.nomeCompleto || typeof candidate.score !== 'number'
    || !Number.isFinite(candidate.score)) return null;
  return { ...mapCandidate(candidate), origem: 'manual', grupoBebe: 'seu' };
}

export function buildManualBabyNameBody(collect: ChatCollectState, nome: string): Record<string, unknown> {
  return {
    situacao: collect.bebeSituacao,
    data_tipo: collect.bebeDataTipo ?? undefined,
    data: collect.bebeData ?? '',
    nome_manual: nome.trim().replace(/\s+/g, ' '),
  };
}

/** Avisos depois do cálculo: sobrenome que bloqueia, nomes ignorados, sem sugestões. */
export function babyNamesNotice(raw: RawBabyNamesResponse, situacao: string | null | undefined, rodadaExtra = false): string | null {
  if (rodadaExtra && !(raw.sugestoes?.length)) {
    return situacao === 'nasceu_registrado'
      ? 'Não encontrei novas formas harmonizadas. As opções já mostradas continuam disponíveis.'
      : 'Não encontrei outros nomes além dos já mostrados. Tente outro estilo.';
  }
  if (situacao === 'nasceu_registrado') {
    return raw.semSugestoes
      ? 'Não encontrei uma forma harmonizada que preserve todos os nomes do registro, sem bloqueios e com nota de pelo menos 70, acima da nota atual. Vejam abaixo a leitura do nome registrado.'
      : null;
  }
  const partes: string[] = [];
  if ((raw.nomesPaisIgnorados ?? []).length > 0) {
    partes.push(
      `Não consegui ler: ${(raw.nomesPaisIgnorados ?? []).join(', ')}. Use só letras, até 5 nomes, separados por vírgula.`,
    );
  }
  const seq = raw.sobrenomesComSequencia ?? [];
  if (raw.modoSugestoes === 'sobrenomes_reduzidos' && seq.length > 0) {
    partes.push(
      `${textoSequenciaSobrenome(seq)}, e nenhum primeiro nome consegue desfazer isso. Como nenhuma sugestão pode ter bloqueio, separei opções com os outros sobrenomes. A escolha dos sobrenomes no registro é da família: confirmem no cartório.`,
    );
  }
  if (raw.semSugestoes) {
    partes.push(
      raw.motivoSemSugestoes === 'sobrenomes_bloqueiam'
        ? 'Com esses sobrenomes, todos os nomes que testei formam uma sequência que pede atenção no mapa do bebê. Veja a leitura dos nomes que vocês pensaram ou confira a grafia dos sobrenomes.'
        : 'Não encontrei nomes que combinem com o mapa do bebê dentro do que você pediu. Tente outro estilo.',
    );
  }
  // O sexo escolhido ficou sem nenhuma sugestão (os sobrenomes bloqueiam quase todos os nomes).
  const faltantes = (raw.gruposSemSugestoes ?? []).filter((g) => g === 'menina' || g === 'menino');
  if (!raw.semSugestoes && faltantes.length > 0) {
    partes.push(
      `Não encontrei nomes de ${faltantes[0] === 'menina' ? 'menina' : 'menino'} que combinem com o mapa do bebê com esses sobrenomes. Veja as outras sugestões ou confira a grafia dos sobrenomes.`,
    );
  }
  return partes.length > 0 ? partes.join(' ') : null;
}

/** "O sobrenome Malickovski já forma a sequência 444 no Triângulo da Vida". */
export function textoSequenciaSobrenome(lista: ReadonlyArray<{ sobrenome: string; codigos: string[] }>): string {
  const codigos = [...new Set(lista.flatMap((s) => s.codigos))];
  const seq = codigos.length > 1 ? `as sequências ${codigos.join(', ')}` : `a sequência ${codigos[0] ?? ''}`;
  if (lista.length === 1) return `O sobrenome ${lista[0]!.sobrenome} já forma ${seq} no Triângulo da Vida`;
  const nomes = lista.map((s) => s.sobrenome);
  return `Os sobrenomes ${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)} já formam ${seq} no Triângulo da Vida`;
}

export interface SecoesBebe {
  seu: CandidateSuggestion[];
  harmonizado: CandidateSuggestion[];
  menina: CandidateSuggestion[];
  menino: CandidateSuggestion[];
  neutro: CandidateSuggestion[];
  outros: CandidateSuggestion[];
}

export const ORDEM_SECOES_BEBE: readonly GrupoBebeChat[] = ['seu', 'harmonizado', 'menina', 'menino', 'neutro'];

export function dividirPorGrupoBebe(lista: CandidateSuggestion[]): SecoesBebe {
  const por = (g: GrupoBebeChat) => lista.filter((s) => s.grupoBebe === g);
  return {
    seu: por('seu'),
    harmonizado: por('harmonizado'),
    menina: por('menina'),
    menino: por('menino'),
    neutro: por('neutro'),
    outros: lista.filter((s) => !s.grupoBebe),
  };
}

export function temSecoesBebe(lista: CandidateSuggestion[]): boolean {
  return lista.some((s) => Boolean(s.grupoBebe));
}
