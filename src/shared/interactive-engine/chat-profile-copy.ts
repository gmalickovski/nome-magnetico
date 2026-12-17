/**
 * Copy do chat conversacional (palpite de perfil + pós-escolha) — Growth/Marca/Marketing.
 * Palpite pré-escolha: sem números. Pós-escolha: só dados do motor.
 */

import type { AreaFocoNomeMagnetico, SubfocoMomento } from './primitives';
import { SUBFOCO_QUESTIONS_BY_AREA } from './copy';
import { buildArtisticoPalpiteLines, type PerfilArtisticoPalpite } from './ramos/artistico';

export { buildArtisticoPalpiteLines };

const AREA_LABEL: Record<AreaFocoNomeMagnetico, string> = {
  prosperidade_financeira: 'finanças e prosperidade',
  carreira_negocios: 'carreira e negócios',
  relacionamentos_harmonia: 'relacionamentos e harmonia',
  autoestima_expressao: 'autoestima e expressão',
};

export const ONDE_LABEL: Record<string, string> = {
  identidade_registro: 'documentos e registros oficiais',
  presenca_digital: 'redes sociais e presença digital',
  rotina_trabalho: 'trabalho, contratos e propostas',
  marca_autoria: 'marca pessoal e projetos autorais',
};

const ONDE_RESPOSTA_LABEL: Record<string, string> = {
  contratos_documentos: 'contratos e documentos',
  redes_sociais: 'redes sociais',
  email_cartao: 'e-mails e cartões',
  marca_negocio: 'marca ou negócio',
  arte_criativo: 'arte ou projetos criativos',
};

function primeiroNome(nome: string): string {
  const t = nome.trim().split(/\s+/).filter(Boolean);
  return t[0] ?? nome.trim();
}

function subfocoLabel(area: AreaFocoNomeMagnetico, subfoco: string | null | undefined): string | null {
  if (!subfoco) return null;
  const spec = SUBFOCO_QUESTIONS_BY_AREA[area];
  const opt = spec.options.find((o) => o.value === subfoco);
  return opt?.label ?? null;
}

export interface ProfilePalpiteInput {
  nomeCompleto: string;
  areaFoco: AreaFocoNomeMagnetico | null;
  subfocoMomento?: SubfocoMomento | string | null;
  ondeAssina?: string[];
  ondeAssinaRaw?: string[];
  sobrenomesObrigatorios?: string[];
  sobrenomesExcluidos?: string[];
  relatoUsuario?: string;
  /** Texto após "O que faltou?" (Em parte / Não). */
  textoCorrecao?: string;
  alertaComplianceLegal?: boolean;
  /** DEV-320: no ramo artístico o retrato fala do perfil artístico, não de foco de carreira. */
  artistico?: PerfilArtisticoPalpite;
  /** DEV-370: respostas do Nome Social que entram no retrato (todas opcionais). */
  nomeUso?: string | null;
  relacaoNome?: string | null;
  estiloPresenca?: string[];
  aberturaMudanca?: string | null;
  areaFocoOutro?: string | null;
}

const RELACAO_NOME_FRASE: Record<string, string> = {
  gosto_muito: 'gosta muito do seu nome',
  falta_algo: 'gosta do seu nome, mas sente que falta algo',
  nao_representa: 'sente que o seu nome não te representa',
  nunca_pensei: 'nunca tinha parado para pensar no seu nome',
};

const ESTILO_PRESENCA_FRASE: Record<string, string> = {
  firme_confiavel: 'firmeza e confiança',
  leve_acolhimento: 'leveza e acolhimento',
  criatividade: 'criatividade marcante',
  elegancia_discreta: 'elegância discreta',
};

const ABERTURA_FRASE: Record<string, string> = {
  quase_nada: 'mudar quase nada, só um detalhe',
  acento_ou_letra: 'mudar um acento ou uma letra',
  tirar_trocar_sobrenome: 'tirar ou trocar um sobrenome',
  o_que_fizer_sentido: 'mudar o que fizer sentido',
};

/** O que a nova assinatura precisa entregar, conforme o foco. */
const ENTREGA_POR_AREA: Record<AreaFocoNomeMagnetico, string> = {
  prosperidade_financeira: 'abrir caminho para a prosperidade',
  carreira_negocios: 'fortalecer a sua carreira',
  relacionamentos_harmonia: 'favorecer as suas relações',
  autoestima_expressao: 'reforçar a sua confiança e a sua expressão',
};

/** Ids de passo que entravam colados no texto livre (ex.: "nome_uso:Gui"). Nunca vão para a tela. */
const PREFIXO_INTERNO = /(^|\s)[a-z]+(?:_[a-z]+)+:\s*/g;

/** DEV-370: tira os ids internos do texto livre e devolve só o que a pessoa escreveu. */
export function limparTextoLivre(texto: string | null | undefined): string {
  return (texto ?? '').replace(PREFIXO_INTERNO, '$1').replace(/\s+/g, ' ').trim();
}

function lista(itens: string[]): string {
  return itens.length <= 1 ? (itens[0] ?? '') : `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`;
}

/** Lista com itens que já têm "e" dentro (ex.: "firmeza e confiança"): o último entra com "além de". */
function listaComposta(itens: string[]): string {
  if (itens.length >= 2 && itens.some((i) => i.includes(' e '))) {
    return `${itens.slice(0, -1).join(', ')}, além de ${itens[itens.length - 1]}`;
  }
  return lista(itens);
}

/** Os rótulos dos subfocos estão em primeira pessoa ("aumentar minha renda"); no retrato, segunda. */
function emSegundaPessoa(texto: string): string {
  return texto
    .replace(/\bminhas\b/gi, 'suas')
    .replace(/\bminha\b/gi, 'sua')
    .replace(/\bmeus\b/gi, 'seus')
    .replace(/\bmeu\b/gi, 'seu');
}

function semPontoFinal(texto: string): string {
  return texto.trim().replace(/[.!?]+$/, '');
}

/** Retrato do Nome Social: como a pessoa se apresenta, o momento e o que a assinatura precisa entregar. */
function linhasNomeSocial(input: ProfilePalpiteInput): string[] {
  const parts: string[] = [];

  const apelido = input.nomeUso?.trim();
  const relacao = input.relacaoNome ? RELACAO_NOME_FRASE[input.relacaoNome] : undefined;
  if (apelido && relacao) parts.push(`No dia a dia te chamam de ${apelido}, e você ${relacao}.`);
  else if (apelido) parts.push(`No dia a dia te chamam de ${apelido}.`);
  else if (relacao) parts.push(`Hoje você ${relacao}.`);

  // Os grupos dos cálculos são mais amplos que as opções exibidas no questionário.
  const onde = (input.ondeAssinaRaw ?? []).map((id) => ONDE_RESPOSTA_LABEL[id]).filter(Boolean);
  if (!input.ondeAssinaRaw) onde.push(...(input.ondeAssina ?? []).map((id) => ONDE_LABEL[id]).filter(Boolean));
  if (onde.length > 0) parts.push(`A sua assinatura aparece principalmente em ${listaComposta(onde)}.`);

  const outro = limparTextoLivre(input.areaFocoOutro);
  if (outro) {
    parts.push(`O que mais pede a sua atenção agora: ${semPontoFinal(outro)}.`);
  } else if (input.areaFoco) {
    let areaLine = `O seu foco agora é ${AREA_LABEL[input.areaFoco]}`;
    const sub = subfocoLabel(input.areaFoco, input.subfocoMomento ?? null);
    if (sub) areaLine += `, com prioridade em ${emSegundaPessoa(sub.toLowerCase())}`;
    parts.push(`${areaLine}.`);
  }

  const estilos = (input.estiloPresenca ?? []).map((id) => ESTILO_PRESENCA_FRASE[id]).filter(Boolean);
  if (estilos.length > 0) parts.push(`Você quer que te percebam com ${listaComposta(estilos)}.`);

  const abertura = input.aberturaMudanca ? ABERTURA_FRASE[input.aberturaMudanca] : undefined;
  if (abertura) parts.push(`Na assinatura, você topa ${abertura}.`);

  const keep = input.sobrenomesObrigatorios?.filter(Boolean) ?? [];
  const drop = input.sobrenomesExcluidos?.filter(Boolean) ?? [];
  if (keep.length > 0) parts.push(`Quer manter ${lista(keep)} na assinatura.`);
  if (drop.length > 0) parts.push(`Prefere não usar ${lista(drop)}.`);

  const entrega = outro ? 'apoiar esse foco' : input.areaFoco ? ENTREGA_POR_AREA[input.areaFoco] : null;
  if (entrega) {
    parts.push(
      keep.length > 0 || apelido
        ? `Então a nova assinatura precisa ${entrega} sem perder o jeito como as pessoas já te conhecem.`
        : `Então a nova assinatura precisa ${entrega}.`,
    );
  }
  return parts;
}

/**
 * Palpite de perfil montado só com respostas do chat, sem números cabalísticos. DEV-370: uma
 * leitura por caminho, sem ids internos nem citação crua do texto livre.
 */
export function buildProfilePalpiteText(input: ProfilePalpiteInput): string {
  const nome = primeiroNome(input.nomeCompleto);
  const parts: string[] = [];

  if (input.alertaComplianceLegal) {
    parts.push(
      'A numerologia ajuda a organizar clareza na rotina, sem substituir cuidados de saúde.'
    );
  }

  const correcao = limparTextoLivre(input.textoCorrecao);
  parts.push(
    correcao
      ? `${nome}, ajustei o retrato com o que você acabou de me contar.`
      : `${nome}, este é o retrato que montei com as suas respostas.`,
  );

  parts.push(...(input.artistico ? buildArtisticoPalpiteLines(input.artistico) : linhasNomeSocial(input)));

  const relato = correcao || limparTextoLivre(input.relatoUsuario);
  if (relato) parts.push(`Também levei em conta o que você escreveu: ${semPontoFinal(relato)}.`);

  parts.push('Esse retrato combina com o seu momento?');
  return parts.join(' ');
}

export interface PostChoicePanelSlice {
  expressao: number;
  destino: number;
  motivacao: number;
  missao: number;
  impressao: number;
  bloqueiosCount: number;
  compatibilidade?: string;
}

/** Uma ou duas frases pós-escolha usando apenas números dos painéis calculados. */
export function buildPostChoiceMotorInsight(
  birth: PostChoicePanelSlice,
  chosen: PostChoicePanelSlice
): string {
  const sentences: string[] = [];

  if (birth.expressao !== chosen.expressao) {
    sentences.push(
      `Sua Expressão passa de ${birth.expressao} para ${chosen.expressao}, ressoando com Destino ${chosen.destino}.`
    );
  } else if (birth.missao !== chosen.missao) {
    sentences.push(
      `Sua Missão vibracional ajusta de ${birth.missao} para ${chosen.missao}, com Destino ${chosen.destino} como referência.`
    );
  }

  if (birth.bloqueiosCount > chosen.bloqueiosCount) {
    const diff = birth.bloqueiosCount - chosen.bloqueiosCount;
    sentences.push(
      `Esta assinatura elimina ${diff} bloqueio${diff > 1 ? 's' : ''} que apareciam no nome de registro.`
    );
  } else if (
    sentences.length === 0 &&
    chosen.compatibilidade &&
    chosen.compatibilidade !== birth.compatibilidade
  ) {
    sentences.push(
      `A compatibilidade Expressão × Destino fica ${chosen.compatibilidade.replace(/_/g, ' ')} nesta opção.`
    );
  }

  return sentences.slice(0, 2).join(' ');
}

export function buildPostSuggestionChoiceBlock(params: {
  assinaturaEscolhida: string;
  notaHoje: number;
  notaEscolhida: number;
  birth: PostChoicePanelSlice;
  chosen: PostChoicePanelSlice;
}): string {
  const head = `Com ${params.assinaturaEscolhida}, a nota vai de ${params.notaHoje} para ${params.notaEscolhida}.`;
  const insight = buildPostChoiceMotorInsight(params.birth, params.chosen);
  return insight ? `${head} ${insight}` : head;
}

/** Palpite de perfil não deve conter dígitos (pré-escolha). */
export function profilePalpiteHasNoDigits(text: string): boolean {
  return !/\d/.test(text);
}
