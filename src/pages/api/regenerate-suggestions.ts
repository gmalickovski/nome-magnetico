import { validRegistration } from '../../shared/interactive-engine/name-preferences';
import { namePreferencesSchema } from '../../backend/numerology/name-preferences-schema';
import { getArquetipo } from '../../backend/numerology/archetypes';
import type { APIRoute } from 'astro';
import { z } from 'zod';
import { supabase as globalSupabase } from '../../backend/db/supabase';
import { getAnalysis, updateAnalysis } from '../../backend/db/analyses';
import { calcularTodosTriangulos, detectarBloqueios } from '../../backend/numerology/triangle';
import { calcularCincoNumeros } from '../../backend/numerology/numbers';
import { mapearFrequencias } from '../../backend/numerology/karmic';
import {
  avaliarNome,
  calcularScoreV1ComOcorrenciasExtras,
  persistenciaScoreFields,
} from '../../backend/numerology/score';
import {
  analisarNomeSocial,
  analisarNomesSocial,
  scoreNascimentoNomeSocial,
} from '../../backend/numerology/products/nome-social';
import {
  mensagemNaoOfertavel,
  motivoNaoOfertavel,
  scoreMinimoSugestao,
} from '../../backend/numerology/suggestion-birth-invariant';
import {
  NOME_SOCIAL_MAX_SUGESTOES_TOTAL,
  validarPedidoGerarMais,
} from '../../backend/numerology/suggestion-gerar-mais-limits';
import { NOME_MAGNETICO_COPY } from '../../shared/interactive-engine/presets/nome-magnetico';
import { buildSelectedSocialSummary } from './analyze';
import type { ResultPanelData } from './decide-live';

const rankingChatSchema = z.object({
  aceitaEncurtarOuApelido: z.boolean().optional(),
  ondeVaiUsar: z.array(z.string().max(80)).max(20).optional(),
  assinaturaAtual: z.string().max(150).optional(),
  restricaoDocumentosLegais: z.boolean().optional(),
  maxNivelGeracao: z.number().finite().optional(),
  afinidades: z
    .object({
      estilo: z.array(z.string().max(60)).max(4).optional(),
      area: z.string().max(60).nullable().optional(),
      subfocos: z.array(z.string().max(60)).max(4).optional(),
    })
    .optional(),
  // DEV-303
  manterPrimeiroNome: z.boolean().optional(),
  acentoNaAssinatura: z.enum(['prefere_sem']).optional(),
  prioridadeConflito: z.enum(['nota', 'mudanca']).optional(),
  // DEV-320: perfil do chat guardado em `parametros_usuario.perfilChat` (sem migration).
  perfilChat: z
    .object({
      motivo: z.enum(['dia_a_dia', 'carreira', 'artistico', 'recomeco', 'bebe']).optional(),
      areaArtistica: z.string().max(40).optional(),
      areaArtisticaOutro: z.string().max(60).optional(),
      detalheArtistico: z.array(z.string().max(40)).max(2).optional(),
      generoPersona: z.enum(['feminino', 'masculino', 'neutro']).optional(),
      imagemArtistica: z.array(z.string().max(40)).max(2).optional(),
      tipoNomeArtistico: z.enum(['proximo', 'diferente', 'ambos']).optional(),
      outrosUsos: z.array(z.string().max(40)).max(6).optional(),
    })
    .optional(),
});

const regenerateSchema = z
  .object({
    preferenciasNome: namePreferencesSchema.optional(),
    analysisId: z.string().min(1).optional(),
    nomeNascimento: z.string().max(200).optional(),
    dataNascimento: z.string().max(30).optional(),
    nomesExcluidos: z.array(z.string().max(150)).max(50).optional(),
    nomesManuaisExcluidos: z.array(z.string().max(150)).max(5).optional(),
    sobrenomesObrigatorios: z.array(z.string().max(80)).max(10).optional(),
    sobrenomesExcluidos: z.array(z.string().max(80)).max(10).optional(),
    estiloPreferido: z
      .enum(['sobrenome_forte', 'ajuste_sutil', 'curto_direto', 'qualquer'])
      .optional(),
    motivoRefinamento: z
      .enum([
        'forcar_sobrenome',
        'preferir_sem_acento',
        'preferir_nome_curto',
        'preferir_nome_completo',
        'testar_variacao_propria',
      ])
      .optional(),
    variacaoPropria: z.string().max(150).optional(),
    selecionarComoPrincipal: z.string().max(150).optional(),
    rankingChat: rankingChatSchema.optional(),
  })
  .refine(
    data =>
      Boolean(data.analysisId?.trim()) ||
      (Boolean(data.nomeNascimento?.trim()) && Boolean(data.dataNascimento?.trim())),
    { message: 'Informe analysisId ou nomeNascimento e dataNascimento' }
  );

function toPtBrDate(raw: string): string {
  const trimmed = raw.trim();
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(trimmed)) return trimmed;
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    const [y, m, d] = trimmed.slice(0, 10).split('-');
    return `${d}/${m}/${y}`;
  }
  return trimmed;
}

function buildPanelData(nome: string, dataPtBr: string, baseDestino: number): ResultPanelData {
  const avaliacao = avaliarNome(nome, dataPtBr, { calcularPotencial: true });
  const triangulos = calcularTodosTriangulos(nome, dataPtBr);
  const bloqueios = detectarBloqueios(triangulos);
  const cinco = calcularCincoNumeros(nome, dataPtBr);
  const sequenciasVida = Object.keys(triangulos.vida.contagemSequencias ?? {});

  const cincoNumerosList = [
    { label: 'Destino', sublabel: 'Caminho e aprendizado de vida', value: cinco.destino ?? baseDestino, icon: '🧭' },
    { label: 'Expressão', sublabel: 'Talentos e como você se projeta', value: cinco.expressao, icon: '✨' },
    { label: 'Motivação', sublabel: 'Desejos da alma e valores íntimos', value: cinco.motivacao, icon: '🔥' },
    { label: 'Missão', sublabel: 'Propósito maior e legado', value: cinco.missao, icon: '🌟' },
    { label: 'Impressão', sublabel: 'Primeira impressão que você causa', value: cinco.impressao, icon: '👁️' },
  ];

  return {
    nomeExibido: nome,
    arquetipo: getArquetipo(cinco.expressao),
    score: avaliacao.score_v3,
    potencial: avaliacao.potencial ?? avaliacao.score_v3,
    destino: cinco.destino ?? baseDestino,
    expressao: cinco.expressao,
    motivacao: cinco.motivacao,
    missao: cinco.missao,
    impressao: cinco.impressao,
    cincoNumeros: cincoNumerosList,
    trianguloVidaLinhas: triangulos.vida.linhas,
    bloqueiosCount: bloqueios.length,
    bloqueiosCodigos: bloqueios.map(b => b.codigo),
    vidaBloqueiosCodigos: triangulos.vida.sequenciasNegativas,
    compatibilidade: (avaliacao as { compatibilidade?: 'favoravel' | 'neutro' | 'desfavoravel' }).compatibilidade ?? 'neutro',
    temBloqueiosVida: sequenciasVida.length > 0,
  };
}

export const POST: APIRoute = async ({ request, locals }) => {
  let user = (locals as any).user;

  if (!user) {
    const authHeader = request.headers.get('authorization') ?? '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (bearerToken) {
      const { data, error } = await globalSupabase.auth.getUser(bearerToken);
      if (!error && data.user) {
        user = data.user;
      }
    }
  }

  if (!user) {
    return new Response(JSON.stringify({ error: 'Autenticação necessária' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Body inválido' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const parsed = regenerateSchema.safeParse(rawBody);
  if (!parsed.success) {
    return new Response(
      JSON.stringify({ error: parsed.error.issues[0]?.message ?? 'Dados inválidos' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const {
    analysisId,
    nomeNascimento: nomeNascimentoBody,
    dataNascimento: dataNascimentoBody,
    nomesExcluidos,
    sobrenomesObrigatorios,
    sobrenomesExcluidos,
    estiloPreferido,
    motivoRefinamento,
    variacaoPropria,
    selecionarComoPrincipal,
    rankingChat,
  } = parsed.data;

  const chatOnly = !analysisId?.trim();
  let analysis: Awaited<ReturnType<typeof getAnalysis>> = null;

  if (!chatOnly) {
    analysis = await getAnalysis(analysisId!);
    if (!analysis || analysis.user_id !== user.id) {
      return new Response(JSON.stringify({ error: 'Análise não encontrada' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    }
  }

  const freqData = chatOnly
    ? {}
    : ((analysis!.frequencias_numeros as Record<string, any> | null) ?? {});
  const rankingAnterior = freqData.ranking ?? {};
  const parametrosAnteriores = freqData.parametros_usuario ?? {};

  const nomeNascimento: string = chatOnly
    ? nomeNascimentoBody!.trim()
    : (rankingAnterior.nomeNascimento as string | undefined)?.trim() ||
      analysis!.nome_completo.trim();
  if (!validRegistration(nomeNascimento, parsed.data.preferenciasNome?.sobrenomesRegistro)) {
    return Response.json({ error: 'Sobrenome de registro inválido.' }, { status: 400 });
  }
  const dataNascimento = chatOnly
    ? toPtBrDate(dataNascimentoBody!)
    : toPtBrDate(
        (rankingAnterior.dataNascimento as string | undefined) || analysis!.data_nascimento
      );

  const sobrenomesObrigEfetivos =
    sobrenomesObrigatorios ?? parametrosAnteriores.sobrenomesObrigatorios ?? [];
  const sobrenomesExclEfetivos =
    sobrenomesExcluidos ?? parametrosAnteriores.sobrenomesExcluidos ?? [];
  const estiloEfetivo =
    estiloPreferido ?? parametrosAnteriores.estiloPreferido ?? 'qualquer';

  if (!selecionarComoPrincipal) {
    const totalJaExibidos = (nomesExcluidos ?? []).length;
    const validacao = validarPedidoGerarMais(totalJaExibidos);
    if (!validacao.ok) {
      return new Response(
        JSON.stringify({
          error: validacao.mensagem,
          codigo: validacao.codigo,
          limiteGerarMais: true,
          maxSugestoes: NOME_SOCIAL_MAX_SUGESTOES_TOTAL,
        }),
        { status: 429, headers: { 'Content-Type': 'application/json' } },
      );
    }
  }

  const rankingChatMerged = {
    aceitaEncurtarOuApelido:
      rankingChat?.aceitaEncurtarOuApelido ??
      Boolean(parametrosAnteriores.aceitaEncurtarApelido),
    ondeVaiUsar:
      rankingChat?.ondeVaiUsar ??
      parametrosAnteriores.ondeVaiUsar ??
      freqData.ondeVaiUsar ??
      [],
    assinaturaAtual:
      rankingChat?.assinaturaAtual ??
      parametrosAnteriores.assinaturaAtual ??
      freqData.assinaturaAtual ??
      undefined,
    restricaoDocumentosLegais:
      rankingChat?.restricaoDocumentosLegais ??
      Boolean(parametrosAnteriores.restricaoDocumentosLegais),
    maxNivelGeracao:
      rankingChat?.maxNivelGeracao ?? parametrosAnteriores.maxNivelGeracao,
    afinidades: rankingChat?.afinidades ?? parametrosAnteriores.afinidades,
    manterPrimeiroNome:
      rankingChat?.manterPrimeiroNome ?? Boolean(parametrosAnteriores.manterPrimeiroNome),
    acentoNaAssinatura:
      rankingChat?.acentoNaAssinatura ?? parametrosAnteriores.acentoNaAssinatura,
    prioridadeConflito:
      rankingChat?.prioridadeConflito ?? parametrosAnteriores.prioridadeConflito,
  };

  const resultado = analisarNomesSocial([], nomeNascimento, dataNascimento, {
    aceitaEncurtarOuApelido:
      rankingChatMerged.aceitaEncurtarOuApelido ||
      estiloEfetivo === 'curto_direto' ||
      motivoRefinamento === 'preferir_nome_curto',
    preferenciasNome: parsed.data.preferenciasNome ?? parametrosAnteriores.preferenciasNome,
    ondeVaiUsar: rankingChatMerged.ondeVaiUsar,
    assinaturaAtual: rankingChatMerged.assinaturaAtual,
    sobrenomesObrigatorios: sobrenomesObrigEfetivos,
    sobrenomesExcluidos: sobrenomesExclEfetivos,
    estiloPreferido: estiloEfetivo,
    nomesExcluidos: selecionarComoPrincipal ? undefined : [...(nomesExcluidos ?? []), ...(parsed.data.nomesManuaisExcluidos ?? [])],
    motivoRefinamento,
    variacaoPropria,
    restricaoDocumentosLegais: rankingChatMerged.restricaoDocumentosLegais || undefined,
    maxNivelGeracao: rankingChatMerged.maxNivelGeracao,
    afinidades: rankingChatMerged.afinidades,
    manterPrimeiroNome: rankingChatMerged.manterPrimeiroNome || undefined,
    acentoNaAssinatura: rankingChatMerged.acentoNaAssinatura,
    prioridadeConflito: rankingChatMerged.prioridadeConflito,
  });

  if (selecionarComoPrincipal && selecionarComoPrincipal.trim().length >= 2) {
    const alvoNorm = selecionarComoPrincipal.trim().toLowerCase();
    const scoreNasc = scoreNascimentoNomeSocial(nomeNascimento, dataNascimento);
  const escolhido =
      resultado.nomesCandidatos.find(
        c => c.nomeCompleto.trim().toLowerCase() === alvoNorm
      ) ?? analisarNomeSocial(selecionarComoPrincipal.trim(), dataNascimento, 'ia');

    const motivoInelegivel = motivoNaoOfertavel(escolhido, scoreNasc);
    if (motivoInelegivel !== null) {
      return new Response(
        JSON.stringify({
          error: mensagemNaoOfertavel(motivoInelegivel, scoreMinimoSugestao(scoreNasc)),
          codigo: 'SUGESTAO_INELEGIVEL',
        }),
        { status: 422, headers: { 'Content-Type': 'application/json' } },
      );
    }

    resultado.melhorNome = escolhido;
    resultado.nomesCandidatos = [
      escolhido,
      ...resultado.nomesCandidatos.filter(
        c => c.nomeCompleto.trim().toLowerCase() !== alvoNorm
      ),
    ];
    resultado.top3 = resultado.nomesCandidatos
      .filter(c => c.nomeCompleto.trim().toLowerCase() !== alvoNorm)
      .slice(0, 3);
  }

  const melhor = resultado.melhorNome;
  const scoreFieldsSocial = melhor
    ? persistenciaScoreFields({
        scoreLegado: calcularScoreV1ComOcorrenciasExtras({
          bloqueios: melhor.bloqueios,
          licoesCarmicas: melhor.licoesCarmicas.length,
          tendenciasOcultas: melhor.tendenciasOcultas.length,
          debitosCarmicos: melhor.debitosCarmicos,
          compatibilidade: melhor.compatibilidade,
        }),
        nomeParaV3: melhor.nomeCompleto,
        dataNascimento,
        nomeNascimentoPotencial: nomeNascimento,
      })
    : {};

  const todosTriangulosSocial = melhor
    ? calcularTodosTriangulos(melhor.nomeCompleto, dataNascimento)
    : null;
  const freqMapSocial = melhor ? mapearFrequencias(melhor.nomeCompleto) : {};

  const novosParametrosUsuario = {
    ...parametrosAnteriores,
    preferenciasNome: parsed.data.preferenciasNome ?? parametrosAnteriores.preferenciasNome,
    sobrenomesObrigatorios: sobrenomesObrigEfetivos,
    sobrenomesExcluidos: sobrenomesExclEfetivos,
    estiloPreferido: estiloEfetivo,
    motivoRefinamento: motivoRefinamento ?? null,
    aceitaEncurtarApelido: rankingChatMerged.aceitaEncurtarOuApelido,
    ondeVaiUsar: rankingChatMerged.ondeVaiUsar,
    assinaturaAtual: rankingChatMerged.assinaturaAtual,
    restricaoDocumentosLegais: rankingChatMerged.restricaoDocumentosLegais,
    maxNivelGeracao: rankingChatMerged.maxNivelGeracao,
    afinidades: rankingChatMerged.afinidades,
    manterPrimeiroNome: rankingChatMerged.manterPrimeiroNome,
    acentoNaAssinatura: rankingChatMerged.acentoNaAssinatura,
    prioridadeConflito: rankingChatMerged.prioridadeConflito,
    perfilChat: rankingChat?.perfilChat ?? parametrosAnteriores.perfilChat,
  };

  const resumoAtualizado = buildSelectedSocialSummary({
    nomeNascimento,
    nomeSocial: melhor?.nomeCompleto ?? nomeNascimento,
    score: melhor?.score,
    bloqueios: melhor?.bloqueios?.length ?? 0,
    compatibilidade: melhor?.compatibilidade,
  });

  const excluidosNorm = new Set(
    (nomesExcluidos ?? []).map(n => n.trim().toLowerCase()).filter(Boolean)
  );
  const nomesRetorno = [
    ...(resultado.melhorNome ? [resultado.melhorNome.nomeCompleto] : []),
    ...resultado.top3.map(c => c.nomeCompleto),
    ...resultado.nomesCandidatos.map(c => c.nomeCompleto),
  ];
  const poolEsgotado =
    !selecionarComoPrincipal &&
    excluidosNorm.size > 0 &&
    nomesRetorno.length > 0 &&
    nomesRetorno.every(n => excluidosNorm.has(n.trim().toLowerCase()));

  if (chatOnly) {
    const melhor = resultado.melhorNome;
    const melhorComPanel = melhor
      ? { ...melhor, panel: buildPanelData(melhor.nomeCompleto, dataNascimento, resultado.destino) }
      : null;
    const top3ComPanel = resultado.top3.map(c => ({
      ...c,
      panel: buildPanelData(c.nomeCompleto, dataNascimento, resultado.destino),
    }));
    const melhorNorm = (melhor?.nomeCompleto ?? '').trim().toLowerCase();
    const nossasSugestoes = resultado.nomesCandidatos
      .filter(c => c.origemSugerida === 'ia' && c.nomeCompleto.trim().toLowerCase() !== melhorNorm)
      .map(c => ({
        ...c,
        panel: buildPanelData(c.nomeCompleto, dataNascimento, resultado.destino),
      }));

    return new Response(
      JSON.stringify({
        melhorNome: melhorComPanel,
        top3: top3ComPanel,
        nossasSugestoes,
        poolEsgotado,
        semOpcoesElegiveis: resultado.semOpcoesElegiveis ?? false,
        scoreNascimento: resultado.scoreNascimento,
        scoreMinimoSugestao: resultado.scoreMinimoSugestao,
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }

  await updateAnalysis(analysis!.id, {
    frequencias_numeros: {
      ...freqData,
      ranking: {
        ...resultado,
        areaFoco: freqData?.areaFoco ?? rankingAnterior?.areaFoco ?? null,
        ondeVaiUsar: rankingChatMerged.ondeVaiUsar ?? freqData?.ondeVaiUsar ?? [],
      },
      frequencias: freqMapSocial,
      selectedNomeSocial: melhor?.nomeCompleto ?? null,
      parametros_usuario: novosParametrosUsuario,
    } as unknown,
    numero_expressao: melhor?.expressao ?? null,
    numero_destino: resultado.destino,
    numero_motivacao: melhor?.motivacao ?? null,
    numero_missao: melhor?.missao ?? null,
    numero_impressao: melhor?.impressao ?? null,
    bloqueios: (melhor?.bloqueios ?? []) as unknown[],
    triangulo_vida: (todosTriangulosSocial?.vida as unknown) ?? null,
    triangulo_pessoal: (todosTriangulosSocial?.pessoal as unknown) ?? null,
    triangulo_social: (todosTriangulosSocial?.social as unknown) ?? null,
    triangulo_destino: (todosTriangulosSocial?.destino as unknown) ?? null,
    licoes_carmicas: (melhor?.licoesCarmicas ?? []) as unknown[],
    tendencias_ocultas: (melhor?.tendenciasOcultas ?? []) as unknown[],
    debitos_carmicos: (melhor?.debitosCarmicos ?? []) as unknown[],
    analise_texto: analysis!.analise_texto?.startsWith('# Relatorio do Nome Social:')
      ? resumoAtualizado
      : analysis!.analise_texto ?? resumoAtualizado,
    ...scoreFieldsSocial,
  });

  const avaliacaoVariacaoPropria =
    variacaoPropria && variacaoPropria.trim().length >= 2
      ? resultado.nomesCandidatos.find(
          c => c.nomeCompleto.trim().toLowerCase() === variacaoPropria.trim().toLowerCase()
        ) ?? analisarNomeSocial(variacaoPropria.trim(), dataNascimento, 'usuario')
      : null;

  const aviso = resultado.avisoSobrenomeExigido ?? null;
  const feedbackMensagem =
    aviso && aviso.precisouAcento
      ? NOME_MAGNETICO_COPY.drawerRefinamento.feedbackSobrenomeComAcentoTemplate
          .replace('{{sobrenome_escolhido}}', aviso.sobrenome)
          .replace('{{nota_nova}}', String(aviso.notaAlcancada))
      : NOME_MAGNETICO_COPY.drawerRefinamento.feedbackPadrao;

  const melhorNorm = (melhor?.nomeCompleto ?? '').trim().toLowerCase();

  // Enriquecimento com ResultPanelData para troca instantânea de modo na UI
  const melhorComPanel = melhor
    ? { ...melhor, panel: buildPanelData(melhor.nomeCompleto, dataNascimento, resultado.destino) }
    : null;

  const top3ComPanel = resultado.top3.map(c => ({
    ...c,
    panel: buildPanelData(c.nomeCompleto, dataNascimento, resultado.destino),
  }));

  const nossasSugestoes = resultado.nomesCandidatos
    .filter(c => c.origemSugerida === 'ia' && c.nomeCompleto.trim().toLowerCase() !== melhorNorm)
    .map(c => ({
      ...c,
      panel: buildPanelData(c.nomeCompleto, dataNascimento, resultado.destino),
    }));

  return new Response(
    JSON.stringify({
      melhorNome: melhorComPanel,
      top3: top3ComPanel,
      nossasSugestoes,
      avaliacaoVariacaoPropria,
      avisoSobrenomeExigido: aviso,
      feedbackMensagem,
      poolEsgotado,
      semOpcoesElegiveis: resultado.semOpcoesElegiveis ?? false,
      scoreNascimento: resultado.scoreNascimento,
      scoreMinimoSugestao: resultado.scoreMinimoSugestao,
    }),
    {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }
  );
};
