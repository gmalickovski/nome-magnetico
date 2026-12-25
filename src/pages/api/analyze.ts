import { matchesPriorChatAnalysis } from '../../backend/numerology/prior-chat-analysis';
import { verificarEstiloBebe } from '../../backend/numerology/products/nome-bebe-chat/estilo-persistido';
import { CONTEXTUAL_RADAR_VERSION } from '../../shared/interactive-engine/radar-context';
import { NOME_SOCIAL_MAX_MANUAIS, normalizarChaveNome, validarNomeManual } from '../../shared/nome-social/manual-name-limits';
import { computeContextualRadarAxes } from '../../shared/interactive-engine/motor-radar';
import {
  chaveNomesCaminho,
  nomesArtisticosPersistSchema,
  nomesBebePersistSchema,
  perfilChatSchema,
} from '../../shared/chat-analysis-persist';
import type { APIRoute } from 'astro';
import { z } from 'zod';
import { createUserClient, supabase as globalSupabase } from '../../backend/db/supabase';
import { hasActiveSubscription } from '../../backend/db/subscriptions';
import {
  createAnalysis,
  updateAnalysis,
  saveMagneticNames,
  hasUsedFreeAnalysis,
  findRecentNomeSocialAnalysisForPdf,
  findReusableFreeAnalysisForUser,
} from '../../backend/db/analyses';
import { calcularTodosTriangulos, detectarBloqueios, todasSequenciasNegativas } from '../../backend/numerology/triangle';
import { calcularCincoNumeros } from '../../backend/numerology/numbers';
import { detectarLicoesCarmicas, detectarTendenciasOcultas, mapearFrequencias, calcularDebitosCarmicos } from '../../backend/numerology/karmic';
import { generateAnalysis, generateSocialAnalysis } from '../../backend/ai/brain';
import {
  avaliarNome,
  calcularPotencialV3,
  calcularScoreV1ComOcorrenciasExtras,
  calcularScoreV1SemOcorrenciasExtras,
  persistenciaScoreFields,
} from '../../backend/numerology/score';
import { isScoreV3 } from '../../backend/numerology/score-version';
import { avaliarCompatibilidade } from '../../backend/numerology/harmonization';
import { verificarDisponibilidadeNomes } from '../../backend/utils/availability';
import {
  analisarNomeSocial,
  analisarNomesSocial,
  scoreNascimentoNomeSocial,
} from '../../backend/numerology/products/nome-social';
import { motivoNaoOfertavel } from '../../backend/numerology/suggestion-birth-invariant';
import type { ProductType } from '../../backend/payments/stripe';
import type { AnalysisProductType } from '../../backend/db/analyses';
import { logError } from '../../backend/utils/error-logger';
import { captureFluxoException } from '../../sentry/fluxo';
import {
  buildDefaultFreeAnalysisMarketingUrls,
  fireFreeAnalysisMarketingEvent,
} from '../../backend/marketing/free-analysis-completed';
import { failStaleAnalysesForUser, markAnalysisFailed, STALE_ERROR_MESSAGE } from '../../backend/db/analysis-processing';
import { notifyPaidAnalysisComplete } from '../../backend/notifications/analysis-complete';

import { BEBE_MAX_NOMES_PAIS, dataPtValida } from '../../shared/interactive-engine/ramos/bebe';

function chaveDataDeNascimento(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const clean = value.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  const date = iso ? `${iso[3]}/${iso[2]}/${iso[1]}` : clean;
  return dataPtValida(date) ? date : null;
}

// A revisão é determinada pelo servidor. Compras sem marcador usam o método DEV-260.
const METODO_SOCIAL_LEGADO = 'nm-dev260';
const METODO_SOCIAL_ATUAL = METODO_SOCIAL_LEGADO;

const MAX_NOMES_MANUAIS_BEBE = BEBE_MAX_NOMES_PAIS + NOME_SOCIAL_MAX_MANUAIS;

const utmSchema = z
  .string()
  .trim()
  .max(200)
  .nullish()
  .transform((value) => (value ? value : null));

const schema = z.object({
  nome_completo: z.string().min(2).max(150),
  data_nascimento: z.string().regex(/^\d{2}\/\d{2}\/\d{4}$/),
  product_type: z
    .enum(['nome_social', 'analise_gratuita'], { errorMap: () => ({ message: 'Produto indisponível.' }) })
    .default('nome_social'),
  nomes_candidatos: z.array(z.string().min(2)).optional(),
  nomes_manuais: z.array(z.string().min(2).max(150).refine(n => !validarNomeManual(n))).max(MAX_NOMES_MANUAIS_BEBE).optional(),
  // campos específicos nome_social (DEV-190 §6: sem genero_preferido e sem estilo_preferido)
  objetivo_apresentacao: z.string().max(500).optional(),
  vibracoes_desejadas: z.string().max(300).optional(),
  contexto_uso: z.string().optional(),
  assinatura_atual: z.string().max(150).optional(),
  area_foco: z.string().max(80).optional(),
  onde_vai_usar: z.array(z.string().max(60)).max(10).optional(),
  aceita_encurtar_apelido: z.boolean().optional().default(false),
  nome_social_principal: z.string().min(2).max(150).optional(),
  // indica que o nome social já foi escolhido (análise sem ranking de candidatos)
  nome_ja_escolhido: z.boolean().optional(),
  /** Export PDF/chat: ranking só com nomes já exibidos no chat (sem gerar sugestões do motor). */
  ranking_somente_chat: z.boolean().optional(),
  prior_chat_intent: z.enum(['check', 'continue']).optional(),
  /** Histórico de sugestões vazio no export — não autogerar candidatos. */
  ranking_vazio_sem_autogeracao: z.boolean().optional(),
  /** DEV-320/DEV-328: perfil do chat e resultados por caminho, guardados em `frequencias_numeros`. */
  perfil_chat: perfilChatSchema.optional(),
  nomes_artisticos: nomesArtisticosPersistSchema.optional(),
  nomes_bebe: nomesBebePersistSchema.optional(),
  // análise gratuita (uma por usuário, sem subscription)
  is_free: z.boolean().optional(),
  gender: z.enum(['Masculino', 'Feminino', 'Neutro']).optional(),
  // Opt-in de marketing. Desmarcado no formulário: ausência vale false.
  opt_in: z.boolean().optional().default(false),
  utm_source: utmSchema,
  utm_medium: utmSchema,
  utm_campaign: utmSchema,
}).superRefine((data, ctx) => {
  const nomes = data.nomes_manuais ?? [];
  if (nomes.length <= NOME_SOCIAL_MAX_MANUAIS) return;
  // O Bebê exporta até cinco nomes da coleta e mais cinco do campo adicional.
  // Só estende o limite para nomes marcados como da família no próprio resultado do Bebê.
  const nomesDaFamilia = new Set(data.nomes_bebe?.seusNomes
    .filter(item => item.grupo === 'seu').map(item => normalizarChaveNome(item.nome)));
  const permiteColetaBebe = data.product_type === 'nome_social'
    && !data.is_free && data.nome_ja_escolhido && data.ranking_somente_chat
    && data.perfil_chat?.motivo === 'bebe' && nomes.every(nome => nomesDaFamilia.has(normalizarChaveNome(nome)));
  if (!permiteColetaBebe) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['nomes_manuais'], message: 'O limite é de 5 nomes testados.' });
  }
});

const AI_TIMEOUT_MS = 75_000;

function withTimeout<T>(promise: Promise<T>, timeoutMs = AI_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('AI_TIMEOUT')), timeoutMs);
    promise
      .then((value) => {
        clearTimeout(timeout);
        resolve(value);
      })
      .catch((error) => {
        clearTimeout(timeout);
        reject(error);
      });
  });
}

export function buildSelectedSocialSummary({
  nomeNascimento,
  nomeSocial,
  score,
  bloqueios,
  compatibilidade,
}: {
  nomeNascimento: string;
  nomeSocial: string;
  score?: number | null;
  bloqueios: number;
  compatibilidade?: string | null;
}): string {
  const scoreText = score == null ? 'em calculo' : `${score}/100`;
  const bloqueioText = bloqueios === 1 ? '1 bloqueio ativo' : `${bloqueios} bloqueios ativos`;
  const compatText = compatibilidade ? `Compatibilidade: ${compatibilidade}.` : '';

  return [
    `# Relatorio do Nome Social: ${nomeSocial}`,
    '',
    `Esta analise foi recalculada a partir dos mesmos dados de nascimento de ${nomeNascimento}, usando ${nomeSocial} como nome principal avaliado.`,
    '',
    `Score numerologico: ${scoreText}.`,
    `Diagnostico de bloqueios: ${bloqueioText}.`,
    compatText,
    '',
    'O relatorio usa o Triangulo da Vida como calculo principal (Pessoal, Social e Destino entram como leitura complementar), os cinco numeros principais e os criterios formais de compatibilidade para comparar o nome social escolhido com a base de nascimento.',
  ].filter(Boolean).join('\n');
}

export const POST: APIRoute = async ({ request, locals }) => {
  let user = (locals as any).user;
  let accessToken = (locals as any).accessToken;

  if (!user || !accessToken) {
    const authHeader = request.headers.get('authorization') ?? '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    if (bearerToken) {
      const { data, error } = await globalSupabase.auth.getUser(bearerToken);
      const apps = data.user?.app_metadata?.apps as string[] | undefined;
      if (!error && data.user && (apps === undefined || apps.includes('nome_magnetico'))) {
        user = data.user;
        accessToken = bearerToken;
      }
    }
  }

  if (!user || !accessToken) {
    return new Response(JSON.stringify({ error: 'Autenticação necessária' }), {
      status: 401, headers: { 'Content-Type': 'application/json' },
    });
  }

  const supabase = createUserClient(accessToken);

  let body: unknown;
  try { body = await request.json(); } catch {
    return new Response(JSON.stringify({ error: 'Body inválido' }), {
      status: 400, headers: { 'Content-Type': 'application/json' },
    });
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return new Response(JSON.stringify({ error: parsed.error.issues[0]?.message }), {
      status: 400, headers: { 'Content-Type': 'application/json' },
    });
  }

  const {
    nome_completo, data_nascimento, product_type,
    nomes_candidatos,
    objetivo_apresentacao, vibracoes_desejadas, contexto_uso,
    assinatura_atual, area_foco, onde_vai_usar, aceita_encurtar_apelido,
    nome_social_principal,
    nome_ja_escolhido,
    ranking_somente_chat,
    ranking_vazio_sem_autogeracao,
    is_free,
    gender: inputGender,
    opt_in,
    utm_source,
    utm_medium,
    utm_campaign,
  } = parsed.data;

  const { data: profile } = await supabase
    .from('profiles')
    .select('gender, role, email, nome, birth_name, birth_date')
    .eq('id', user.id)
    .single();

  const gender: string = inputGender || profile?.gender || 'Neutro';
  const isAdmin = profile?.role === 'admin';

  const isGratuita = product_type === 'analise_gratuita' || is_free === true;

  if (parsed.data.prior_chat_intent === 'check') {
    const result = (analysisId: string | null) => new Response(JSON.stringify({ analysisId }), {
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
    if (product_type !== 'nome_social' || is_free || !nome_ja_escolhido || !ranking_somente_chat
      || !nome_social_principal?.trim() || !parsed.data.perfil_chat?.motivo) return result(null);
    if (!isAdmin && !await hasActiveSubscription(user.id, product_type)) {
      return new Response(JSON.stringify({ error: 'Subscription inativa para este produto' }), {
        status: 403, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      });
    }
    const { data, error } = await supabase.from('analyses')
      .select('id,data_nascimento,frequencias_numeros,social_name_inputs(nome_nascimento,data_nascimento,nomes_candidatos,onde_vai_usar,objetivo_apresentacao,vibracoes_desejadas,contexto_uso,assinatura_atual,aceita_encurtar_apelido)')
      .eq('social_name_inputs.user_id', user.id)
      .eq('user_id', user.id)
      .eq('product_type', 'nome_social')
      .eq('is_free', false)
      .eq('status', 'complete')
      .eq('nome_completo', nome_social_principal.trim())
      .order('created_at', { ascending: false })
      .limit(10);
    if (error || !data) return result(null);
    return result(data.find(row => matchesPriorChatAnalysis(row, parsed.data))?.id ?? null);
  }

  // Verificar acesso
  if (isGratuita) {
    if (nome_ja_escolhido === true) {
      const existingFree = await findReusableFreeAnalysisForUser(user.id);
      if (existingFree) {
        return new Response(JSON.stringify({ analysisId: existingFree.id, reused: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    }

    // Análise gratuita: verificar se já foi utilizada (admin e dev isentos para fins de teste)
    const jaUsou = await hasUsedFreeAnalysis(user.id);
    const isDev = import.meta.env?.DEV === true;
    
    if (jaUsou && !isAdmin && !isDev) {
      return new Response(JSON.stringify({ error: 'Análise gratuita já utilizada. Acesse "Minhas Análises" para ver seu relatório.' }), {
        status: 403, headers: { 'Content-Type': 'application/json' },
      });
    }
  } else {
    // Análise paga: verificar subscription
    const hasAccess = await hasActiveSubscription(user.id, product_type as ProductType);
    if (!hasAccess && !isAdmin) {
      return new Response(JSON.stringify({ error: 'Subscription inativa para este produto' }), {
        status: 403, headers: { 'Content-Type': 'application/json' },
      });
    }

    await failStaleAnalysesForUser(user.id, product_type as AnalysisProductType);
  }

  const isBabyChatPath = parsed.data.perfil_chat?.motivo === 'bebe';
  const isCustomChatProductPath =
    parsed.data.perfil_chat?.motivo === 'artistico' || isBabyChatPath;

  if (!isBabyChatPath && (product_type === 'nome_social' || isGratuita)) {
    const parts = data_nascimento.split('/');
    const birthDateDb = parts.length === 3 ? `${parts[2]}-${parts[1]}-${parts[0]}` : data_nascimento;
    const shouldUpdateBirthProfile =
      profile?.birth_name !== nome_completo.trim() ||
      profile?.birth_date !== birthDateDb ||
      (gender && profile?.gender !== gender);

    if (shouldUpdateBirthProfile) {
      const updates: any = {
        birth_name: nome_completo.trim(),
        birth_date: birthDateDb,
        updated_at: new Date().toISOString(),
      };
      if (gender) {
        updates.gender = gender;
      }

      const { error: birthProfileError } = await supabase
        .from('profiles')
        .update(updates)
        .eq('id', user.id);

      if (birthProfileError) {
        console.warn('[analyze] falha ao salvar dados base do perfil:', birthProfileError.message);
      }
    }
  }

  const manualNames = new Set((parsed.data.nomes_manuais ?? []).map(normalizarChaveNome));
  const isChatPdfChosenSocial =
    product_type === 'nome_social' &&
    nome_ja_escolhido === true &&
    Boolean(nome_social_principal?.trim());

  if (isChatPdfChosenSocial) {
    const existing = await findRecentNomeSocialAnalysisForPdf(
      user.id,
      nome_social_principal!.trim()
    );
    const existingFreq = existing?.frequencias_numeros as any;
    const requestedMotivo = parsed.data.perfil_chat?.motivo ?? null;
    const existingMotivo = existingFreq?.perfilChat?.motivo ?? null;
    // A coluna nome_completo contém o nome escolhido, não o nascimento da análise.
    // Só o retrato histórico pode confirmar que uma tentativa recente é a mesma.
    const nascimentoNotaSalva = existingFreq?.ranking?.nomeNascimento;
    const dataSolicitada = chaveDataDeNascimento(data_nascimento);
    const mesmoNascimento =
      typeof nascimentoNotaSalva === 'string' && Boolean(nascimentoNotaSalva.trim()) &&
      normalizarChaveNome(nascimentoNotaSalva) === normalizarChaveNome(nome_completo) &&
      dataSolicitada !== null &&
      chaveDataDeNascimento(existingFreq?.ranking?.dataNascimento ?? existing?.data_nascimento) === dataSolicitada;
    const exportMatches =
      (existingFreq?.metodoNumerologico ?? METODO_SOCIAL_LEGADO) === METODO_SOCIAL_ATUAL &&
      (requestedMotivo === 'artistico' || requestedMotivo === 'bebe' || mesmoNascimento) &&
      existingMotivo === requestedMotivo &&
      (!parsed.data.nomes_artisticos ||
        chaveNomesCaminho(existingFreq?.nomesArtisticos) === chaveNomesCaminho(parsed.data.nomes_artisticos)) &&
      (!parsed.data.nomes_bebe ||
        chaveNomesCaminho(existingFreq?.nomesBebe) === chaveNomesCaminho(parsed.data.nomes_bebe)) &&
      (!ranking_somente_chat || (
        JSON.stringify(existingFreq?.ranking?.nomesCandidatos?.map((c: any) => normalizarChaveNome(c.nomeCompleto))) === JSON.stringify((nomes_candidatos ?? []).map(normalizarChaveNome)) &&
        JSON.stringify(existingFreq?.ranking?.nomesCandidatos?.filter((c: any) => c.origem === 'manual').map((c: any) => normalizarChaveNome(c.nomeCompleto))) === JSON.stringify(Array.from(manualNames)) &&
        existingFreq?.areaFoco === (area_foco ?? null) && JSON.stringify(existingFreq?.ondeVaiUsar ?? []) === JSON.stringify(onde_vai_usar ?? [])
      ));
    const explicitlyNew = parsed.data.prior_chat_intent === 'continue' && ranking_somente_chat && !isGratuita;
    if (existing && exportMatches && !(explicitlyNew && existing.status === 'complete')) {
      return new Response(JSON.stringify({ analysisId: existing.id, reused: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
  }

  // Criar análise no banco
  const analysisDisplayName =
    product_type === 'nome_social' && nome_social_principal
      ? nome_social_principal.trim()
      : nome_completo;

  const optIn = isGratuita && opt_in === true;
  const optInData = optIn ? new Date().toISOString() : null;

  const analysis = await createAnalysis({
    userId: user.id,
    productType: product_type as AnalysisProductType,
    nomeCompleto: analysisDisplayName,
    dataNascimento: data_nascimento,
    isFree: isGratuita,
    ...(isGratuita ? { optIn, optInData } : {}),
  });

  const userEmail = (user.email || profile?.email || '').trim();
  const userFirstName = profile?.nome?.split(' ')[0] ?? userEmail.split('@')[0] ?? 'Cliente';

  // Processar em background (não bloqueia a resposta)
  void (async () => {
    try {
      await updateAnalysis(analysis.id, { status: 'processing' });

      let analiseTexto = '';
      let marketingStats = {
        score: null as number | null,
        potencial: null as number | null,
        bloqueios: 0,
        licoesCarmicas: 0,
        tendenciasOcultas: 0,
        debitosCarmicos: 0,
      };

      if (
        product_type === 'nome_social' &&
        (!nome_ja_escolhido || Boolean(nome_social_principal?.trim()))
      ) {
        // ── Produto: Nome Social (sem LLM quando o nome social já foi escolhido no chat) ──
        const candidatos = nomes_candidatos ?? [];

        const somenteChat =
          Boolean(ranking_somente_chat) || Boolean(ranking_vazio_sem_autogeracao);

        const resultado = analisarNomesSocial(
          candidatos,
          nome_completo,
          data_nascimento,
          {
            aceitaEncurtarOuApelido: Boolean(aceita_encurtar_apelido),
            ondeVaiUsar: onde_vai_usar,
            assinaturaAtual: assinatura_atual,
            somenteCandidatosInformados: somenteChat,
          }
        );

        if (somenteChat && manualNames.size > 0) {
          const seen = new Set<string>();
          const scoreNascChat = scoreNascimentoNomeSocial(nome_completo, data_nascimento);
          resultado.nomesCandidatos = candidatos.filter(n => {
            const key = normalizarChaveNome(n);
            if (seen.has(key)) return false;
            seen.add(key); return true;
          }).map(n => {
            const evaluated = analisarNomeSocial(n, data_nascimento, 'usuario');
            return { ...evaluated, score: avaliarNome(n, data_nascimento).score_v3, nomeCompleto: n, origem: manualNames.has(normalizarChaveNome(n)) ? 'manual' as const : 'gerado' as const };
          }).filter(c =>
            // Nome digitado pelo usuário é escolha dele; sugestão do sistema segue R1/R2 (DEV-301).
            c.origem === 'manual' || motivoNaoOfertavel(c, scoreNascChat) === null
          );
        }
        if (nome_social_principal) {
          const principalNormalizado = nome_social_principal.trim().toLowerCase();
          const scoreNasc = scoreNascimentoNomeSocial(nome_completo, data_nascimento);
          const nomeEscolhido =
            resultado.nomesCandidatos.find(
              candidato => candidato.nomeCompleto.trim().toLowerCase() === principalNormalizado
            ) ?? analisarNomeSocial(nome_social_principal, data_nascimento, 'usuario');

          if (!isCustomChatProductPath && !manualNames.has(principalNormalizado) && motivoNaoOfertavel(nomeEscolhido, scoreNasc) !== null) {
            resultado.melhorNome = null;
            resultado.semOpcoesElegiveis = true;
          } else {
            resultado.melhorNome = nomeEscolhido;
            if (!somenteChat) {
              resultado.nomesCandidatos = [
                nomeEscolhido,
                ...resultado.nomesCandidatos.filter(
                  candidato => candidato.nomeCompleto.trim().toLowerCase() !== principalNormalizado
                ),
              ];
              resultado.top3 = resultado.nomesCandidatos
                .filter(candidato => candidato.nomeCompleto.trim().toLowerCase() !== principalNormalizado)
                .slice(0, 3);
            }
          }
        }

        const melhor = resultado.melhorNome;
        let scoreFieldsSocial: { score: number | null; score_v3?: number; score_version?: string; potencial?: number } = melhor
          ? persistenciaScoreFields({
              scoreLegado: calcularScoreV1ComOcorrenciasExtras({
                bloqueios: melhor.bloqueios,
                licoesCarmicas: melhor.licoesCarmicas.length,
                tendenciasOcultas: melhor.tendenciasOcultas.length,
                debitosCarmicos: melhor.debitosCarmicos,
                compatibilidade: melhor.compatibilidade,
              }),
              nomeParaV3: melhor.nomeCompleto,
              dataNascimento: data_nascimento,
              nomeNascimentoPotencial: nome_completo,
            })
          : { score: null as number | null };
        if (melhor && manualNames.has(normalizarChaveNome(melhor.nomeCompleto))) {
          const manualScore = avaliarNome(melhor.nomeCompleto, data_nascimento).score_v3;
          scoreFieldsSocial = { ...scoreFieldsSocial, score: manualScore, score_v3: manualScore, score_version: 'v3' };
        }
        const potencialCalculado =
          'potencial' in scoreFieldsSocial && typeof scoreFieldsSocial.potencial === 'number'
            ? scoreFieldsSocial.potencial
            : (isGratuita && optIn ? calcularPotencialV3(nome_completo, data_nascimento) : null);
        marketingStats = {
          score: melhor?.score ?? null,
          potencial: potencialCalculado,
          bloqueios: melhor?.bloqueios?.length ?? 0,
          licoesCarmicas: melhor?.licoesCarmicas?.length ?? 0,
          tendenciasOcultas: melhor?.tendenciasOcultas?.length ?? 0,
          debitosCarmicos: melhor?.debitosCarmicos?.length ?? 0,
        };
        const todosTriangulosSocial = melhor
          ? calcularTodosTriangulos(melhor.nomeCompleto, data_nascimento)
          : null;
        const freqMapSocial = melhor ? mapearFrequencias(melhor.nomeCompleto) : {};
        const nomesBebeVerificados = verificarEstiloBebe(parsed.data.nomes_bebe, parsed.data.perfil_chat, parsed.data.nomes_manuais ?? []);

        await updateAnalysis(analysis.id, {
          frequencias_numeros: {
            metodoNumerologico: METODO_SOCIAL_ATUAL,
            ranking: {
              ...resultado,
              areaFoco: area_foco ?? null,
              ondeVaiUsar: onde_vai_usar ?? [],
            },
            rankingSomenteChat: somenteChat,
            ...(parsed.data.perfil_chat ? { perfilChat: parsed.data.perfil_chat } : {}),
            ...(parsed.data.nomes_artisticos ? { nomesArtisticos: parsed.data.nomes_artisticos } : {}),
            ...(parsed.data.nomes_bebe ? { nomesBebe: nomesBebeVerificados } : {}),
            scoreVersion: scoreFieldsSocial.score_version ?? (isScoreV3() ? 'v3' : 'v1'),
            radarVersion: CONTEXTUAL_RADAR_VERSION,
            radarSnapshot: nome_social_principal ? {
              birthName: nome_completo, selectedName: nome_social_principal,
              context: { areaFoco: area_foco ?? null, ondeAssinaRaw: onde_vai_usar ?? [] },
              birth: computeContextualRadarAxes(nome_completo, data_nascimento, { areaFoco: area_foco, ondeAssinaRaw: onde_vai_usar }),
              selected: computeContextualRadarAxes(nome_social_principal, data_nascimento, { areaFoco: area_foco, ondeAssinaRaw: onde_vai_usar }),
            } : null,
            frequencias: freqMapSocial,
            selectedNomeSocial: nome_social_principal ? melhor?.nomeCompleto ?? nome_social_principal : null,
            assinaturaAtual: assinatura_atual?.trim() || null,
            areaFoco: area_foco ?? null,
            ondeVaiUsar: onde_vai_usar ?? [],
            aceitaEncurtarApelido: Boolean(aceita_encurtar_apelido),
          } as unknown,
          numero_expressao:    melhor?.expressao    ?? null,
          numero_destino:      resultado.destino,
          numero_motivacao:    melhor?.motivacao    ?? null,
          numero_missao:       melhor?.missao       ?? null,
          numero_impressao:    melhor?.impressao    ?? null,
          bloqueios:           (melhor?.bloqueios   ?? []) as unknown[],
          triangulo_vida:      todosTriangulosSocial?.vida    as unknown ?? null,
          triangulo_pessoal:   todosTriangulosSocial?.pessoal as unknown ?? null,
          triangulo_social:    todosTriangulosSocial?.social  as unknown ?? null,
          triangulo_destino:   todosTriangulosSocial?.destino as unknown ?? null,
          licoes_carmicas:     (melhor?.licoesCarmicas    ?? []) as unknown[],
          tendencias_ocultas:  (melhor?.tendenciasOcultas ?? []) as unknown[],
          debitos_carmicos:    (melhor?.debitosCarmicos   ?? []) as unknown[],
          ...scoreFieldsSocial,
        });

        // Salvar inputs do formulário para histórico (sem genero_preferido nem estilo_preferido — LGPD art. 6º III)
        if (!isBabyChatPath) {
          const parts = data_nascimento.split('/');
          const dataNascIso = parts.length === 3 ? `${parts[2]}-${parts[1]}-${parts[0]}` : data_nascimento;
          await supabase.from('social_name_inputs').insert({
            analysis_id: analysis.id,
            user_id: user.id,
            nome_nascimento: nome_completo,
            data_nascimento: dataNascIso,
            objetivo_apresentacao: objetivo_apresentacao ?? null,
            vibracoes_desejadas: vibracoes_desejadas ?? null,
            contexto_uso: (onde_vai_usar && onde_vai_usar.length > 0 ? onde_vai_usar.join(', ') : contexto_uso) ?? null,
            assinatura_atual: assinatura_atual?.trim() || null,
            onde_vai_usar: onde_vai_usar ?? [],
            aceita_encurtar_apelido: Boolean(aceita_encurtar_apelido),
            nomes_candidatos: candidatos,
          });
        }

        if (nome_social_principal || nome_ja_escolhido) {
          analiseTexto = buildSelectedSocialSummary({
            nomeNascimento: nome_completo,
            nomeSocial: melhor?.nomeCompleto ?? nome_social_principal ?? nome_completo,
            score: melhor?.score,
            bloqueios: melhor?.bloqueios?.length ?? 0,
            compatibilidade: melhor?.compatibilidade,
          });
        } else {
          analiseTexto = await withTimeout(generateSocialAnalysis(
            {
              resultado,
              nomeNascimento: nome_completo,
              objetivoApresentacao: objetivo_apresentacao,
              vibracoesDesejadas: vibracoes_desejadas,
              contextoUso: onde_vai_usar && onde_vai_usar.length > 0 ? onde_vai_usar.join(', ') : contexto_uso,
              assinaturaAtual: assinatura_atual?.trim() || undefined,
              ondeVaiUsar: onde_vai_usar,
              aceitaEncurtarApelido: Boolean(aceita_encurtar_apelido),
            },
            user.id,
            analysis.id
          ));
        }
      } else {
        // ── Produto: fallback genérico (não deve ocorrer com os 3 produtos definidos) ──
        const todosTriangulos = calcularTodosTriangulos(nome_completo, data_nascimento);
        const bloqueios = detectarBloqueios(todosTriangulos);
        const sequenciasNegativas = todasSequenciasNegativas(todosTriangulos);
        const cincoNumeros = calcularCincoNumeros(nome_completo, data_nascimento);

        const licoesCarmicas = detectarLicoesCarmicas(nome_completo);
        const tendenciasOcultas = detectarTendenciasOcultas(nome_completo);
        const frequenciasNumeros = mapearFrequencias(nome_completo);
        const debitosCarmicos = calcularDebitosCarmicos(
          data_nascimento,
          cincoNumeros.destino,
          cincoNumeros.motivacao,
          cincoNumeros.expressao
        );

        const arcanoRegente = todosTriangulos.vida.arcanoRegente;

        const compatibilidade = avaliarCompatibilidade(cincoNumeros.expressao, cincoNumeros.destino);
        const scoreLegado = calcularScoreV1SemOcorrenciasExtras({
          bloqueios,
          licoesCarmicas: licoesCarmicas.length,
          tendenciasOcultas: tendenciasOcultas.length,
          debitosCarmicos,
          compatibilidade,
        });
        const scoreFields = persistenciaScoreFields({
          scoreLegado,
          nomeParaV3: nome_completo,
          dataNascimento: data_nascimento,
        });

        const potencialCalculadoNomeCompleto =
          'potencial' in scoreFields && typeof scoreFields.potencial === 'number'
            ? scoreFields.potencial
            : (isGratuita && optIn ? calcularPotencialV3(nome_completo, data_nascimento) : null);

        marketingStats = {
          score: isScoreV3() ? avaliarNome(nome_completo, data_nascimento).score_v3 : scoreLegado,
          potencial: potencialCalculadoNomeCompleto,
          bloqueios: bloqueios.length,
          licoesCarmicas: licoesCarmicas.length,
          tendenciasOcultas: tendenciasOcultas.length,
          debitosCarmicos: debitosCarmicos.length,
        };

        await updateAnalysis(analysis.id, {
          numero_expressao: cincoNumeros.expressao,
          numero_destino: cincoNumeros.destino,
          numero_motivacao: cincoNumeros.motivacao,
          numero_missao: cincoNumeros.missao,
          numero_impressao: cincoNumeros.impressao,
          arcano_regente: arcanoRegente,
          bloqueios: bloqueios as unknown[],
          triangulo_vida: todosTriangulos.vida as unknown,
          triangulo_pessoal: todosTriangulos.pessoal as unknown,
          triangulo_social: todosTriangulos.social as unknown,
          triangulo_destino: todosTriangulos.destino as unknown,
          licoes_carmicas: licoesCarmicas as unknown[],
          tendencias_ocultas: tendenciasOcultas as unknown[],
          debitos_carmicos: debitosCarmicos as unknown[],
          frequencias_numeros: {
            frequencias: frequenciasNumeros,
            ranking: {
              melhorNome: { nomeCompleto: nome_completo.trim() },
              dataNascimento: data_nascimento,
            },
          } as unknown,
          ...scoreFields,
        });

        if (isGratuita) {
          analiseTexto = '';
        } else {
          analiseTexto = await withTimeout(generateAnalysis(
            {
              nomeCompleto: nome_completo,
              dataNascimento: data_nascimento,
              cincoNumeros,
              arcanoRegente,
              todosTriangulos,
              bloqueios,
              licoesCarmicas,
              tendenciasOcultas,
              debitosCarmicos,
              gender,
              isCurrentNameAnalysis: !!nome_ja_escolhido || isGratuita,
              isFreeAnalysis: isGratuita,
            },
            user.id,
            analysis.id
          ));
        }

        void sequenciasNegativas;
      }

      // Salva o texto da IA e marca como completo — aplica a TODOS os produtos
      const completedAt = new Date();
      await updateAnalysis(analysis.id, {
        analise_texto: analiseTexto,
        status: 'complete',
        completed_at: completedAt.toISOString(),
        ...(isGratuita ? { score: marketingStats.score } : {}),
      });

      // Marketing só com opt-in. Falha aqui não altera a análise nem a resposta HTTP.
      if (!isGratuita && product_type === 'nome_social' && userEmail) {
        const notified = await notifyPaidAnalysisComplete({
          email: userEmail,
          firstName: userFirstName,
          productType: 'nome_social',
          analysisId: analysis.id,
        });
        if (!notified) {
          console.error(
            JSON.stringify({
              scope: 'analyze',
              event: 'user.analysis_complete',
              ok: false,
              analysisId: analysis.id,
              userId: user.id,
            }),
          );
          captureFluxoException('notify_transacional', new Error('analysis_complete_notify_failed'), {
            analysis_id: analysis.id,
          });
        }
      }

      if (isGratuita && optIn) {
        const email = userEmail;
        const score = marketingStats.score;
        if (email && typeof score === 'number' && Number.isFinite(score)) {
          const appUrl = process.env.APP_URL ?? 'https://nomemagnetico.com.br';
          const urls = buildDefaultFreeAnalysisMarketingUrls(appUrl, analysis.id);
          fireFreeAnalysisMarketingEvent({
            email,
            nomeCompleto: nome_completo,
            concluidaEm: completedAt,
            analiseId: analysis.id,
            score,
            potencial: marketingStats.potencial,
            optIn: true,
            optInEm: optInData,
            utmSource: utm_source,
            utmMedium: utm_medium,
            utmCampaign: utm_campaign,
            ...urls,
          });
        } else {
          console.warn('[analyze] opt-in de marketing sem e-mail ou score — evento ignorado');
        }
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      const isQuota = errMsg.includes('QUOTA_EXCEEDED');
      const isTimeout = errMsg.includes('AI_TIMEOUT');
      console.error('[analyze] Erro ao processar:', isQuota ? 'QUOTA_EXCEEDED (Groq + OpenAI)' : err);
      if (isGratuita) captureFluxoException('resultado_gratis', err);

      const friendlyMessage = isQuota || isTimeout
        ? 'Nosso sistema de análise está com alta demanda agora. Por favor, tente novamente em alguns minutos. 🙏'
        : 'Nao foi possivel concluir a analise agora. Tente novamente em alguns instantes.';

      await Promise.all([
        updateAnalysis(analysis.id, {
          status: 'error',
          error_message: friendlyMessage,
        }),
        logError({
          type: isTimeout ? 'ai_timeout' : isQuota ? 'ai_timeout' : 'other',
          severity: 'critical',
          userId: user.id,
          analysisId: analysis.id,
          message: errMsg,
          details: { productType: product_type, url: '/api/analyze', friendlyMessage },
          // Análise paga: o logError avisa o Sentry (a grátis já foi reportada acima).
          error: err,
          fluxo: isGratuita ? 'resultado_gratis' : 'nomes_dia_a_dia',
          sentry: !isGratuita,
        }),
      ]);
    }
  })().catch(async (err) => {
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error('[analyze] Erro não tratado no worker em background:', errMsg);
    captureFluxoException('resultado_gratis', err, { analysis_id: analysis.id, fase: 'background_unhandled' });
    await markAnalysisFailed(
      analysis.id,
      STALE_ERROR_MESSAGE,
    );
  });

  return new Response(JSON.stringify({ analysisId: analysis.id }), {
    status: 200, headers: { 'Content-Type': 'application/json' },
  });
};
