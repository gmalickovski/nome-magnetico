/**
 * Ramo artístico do chat do Nome Magnético (DEV-320 e DEV-321).
 *
 * Tudo que é específico de nome artístico mora aqui: opções das perguntas, rótulos,
 * aviso informativo, mapeamento para o motor e frases do palpite. O roteiro padrão
 * (`questionnaire-adaptive.ts`, `questionnaire-map.ts`, `chat-profile-copy.ts`) só
 * importa daqui, para que mudar o ramo artístico não mexa no Nome Social e vice-versa.
 *
 * Só imports de tipo dos módulos do roteiro padrão (sem dependência circular em runtime).
 */

import type { QuestionOption } from '../questionnaire-adaptive';
import type { QuestionnaireProfile, RankingOpcoesPatch } from '../questionnaire-map';

// ── Opções das perguntas ─────────────────────────────────────────────────────

export type AreaArtistica =
  | 'cantor'
  | 'ator'
  | 'personagem'
  | 'criador_conteudo'
  | 'escritor'
  | 'dj_produtor'
  | 'outra';

export const AREA_ARTISTICA_OPTIONS: QuestionOption[] = [
  { id: 'cantor', label: 'Cantor ou cantora' },
  { id: 'ator', label: 'Ator ou atriz' },
  { id: 'personagem', label: 'Personagem, drag ou humor' },
  { id: 'criador_conteudo', label: 'Criação de conteúdo' },
  { id: 'escritor', label: 'Escrita' },
  { id: 'dj_produtor', label: 'DJ ou produção musical' },
  // O id termina em `_outro`, que abre o campo de texto (até 60 caracteres).
  { id: 'area_artistica_outro', label: 'Outra área' },
];

export const DETALHE_ARTISTICO_BY_AREA: Partial<Record<AreaArtistica, QuestionOption[]>> = {
  cantor: [
    { id: 'pop', label: 'Pop' },
    { id: 'funk', label: 'Funk' },
    { id: 'sertanejo', label: 'Sertanejo' },
    { id: 'rap_trap', label: 'Rap ou trap' },
    { id: 'mpb', label: 'MPB' },
    { id: 'samba', label: 'Samba' },
    { id: 'pagode', label: 'Pagode' },
    { id: 'gospel', label: 'Gospel' },
    { id: 'rock', label: 'Rock' },
    { id: 'eletronica', label: 'Eletrônica' },
  ],
  ator: [
    { id: 'drama', label: 'Drama e novela' },
    { id: 'comedia', label: 'Comédia' },
    { id: 'teatro_musical', label: 'Teatro e musical' },
    { id: 'publicidade_tv', label: 'Publicidade e apresentação' },
  ],
  personagem: [
    { id: 'drag', label: 'Drag' },
    { id: 'humor', label: 'Humor e stand-up' },
    { id: 'infantil', label: 'Personagem infantil' },
    { id: 'persona_digital', label: 'Persona digital' },
  ],
};

export const DETALHE_ARTISTICO_PROMPT: Partial<Record<AreaArtistica, string>> = {
  cantor: 'Qual estilo de música você faz?',
  ator: 'Em que tipo de trabalho você mais atua?',
  personagem: 'Qual é o estilo da persona?',
};

export const GENERO_PERSONA_OPTIONS: QuestionOption[] = [
  { id: 'feminino', label: 'Feminino' },
  { id: 'masculino', label: 'Masculino' },
  { id: 'neutro', label: 'Neutro ou ambíguo' },
];

export const IMAGEM_ARTISTICA_OPTIONS: QuestionOption[] = [
  { id: 'marcante', label: 'Marcante' },
  { id: 'sofisticada', label: 'Sofisticada' },
  { id: 'divertida', label: 'Divertida' },
  { id: 'misteriosa', label: 'Misteriosa' },
  { id: 'popular', label: 'Popular' },
];

export type TipoNomeArtistico = 'proximo' | 'diferente' | 'ambos';

export const TIPO_NOME_ARTISTICO_OPTIONS: QuestionOption[] = [
  { id: 'proximo', label: 'Próximo do meu nome' },
  { id: 'diferente', label: 'Totalmente diferente' },
  { id: 'ambos', label: 'As duas coisas' },
];

// ── Rótulos ──────────────────────────────────────────────────────────────────

export function labelAreaArtistica(id: string | null | undefined): string | null {
  return AREA_ARTISTICA_OPTIONS.find((o) => o.id === id)?.label ?? null;
}

export function labelDetalheArtistico(area: string | null | undefined, id: string): string | null {
  // O agrupamento antigo não identifica o gênero escolhido. Só existe na leitura.
  if (area === 'cantor' && id === 'mpb_samba') return 'MPB, samba ou pagode';
  const opts = area ? DETALHE_ARTISTICO_BY_AREA[area as AreaArtistica] : undefined;
  return opts?.find((o) => o.id === id)?.label ?? null;
}

export function labelImagemArtistica(id: string): string | null {
  return IMAGEM_ARTISTICA_OPTIONS.find((o) => o.id === id)?.label ?? null;
}

/** Áreas que têm a pergunta de detalhe (gênero musical, tipo de papel ou estilo). */
export function areaTemDetalheArtistico(area: string | null | undefined): boolean {
  return Boolean(area && DETALHE_ARTISTICO_BY_AREA[area as AreaArtistica]);
}

// ── Aviso informativo (contratos e documentos) ───────────────────────────────

const USOS_COM_AVISO_ARTISTICO = ['contratos', 'documentos', 'registro_marca', 'empresa_cnpj'];

export function precisaAvisoArtisticoContratos(
  motivo: string | null | undefined,
  outrosUsos: readonly string[] | null | undefined,
): boolean {
  return motivo === 'artistico' && Boolean(outrosUsos?.some((u) => USOS_COM_AVISO_ARTISTICO.includes(u)));
}

/** Aviso só informativo (sem orientação jurídica). Base: DEV-319. Sem travessão e sem promessa. */
export const AVISO_ARTISTICO_CONTRATOS_TEXT =
  'Uma informação importante sobre nome artístico: contratos, documentos e cadastros oficiais seguem o seu nome civil e o seu CPF. ' +
  'O nome artístico costuma aparecer junto, como "conhecido artisticamente como". ' +
  'Quem quer exclusividade sobre o nome pode registrá-lo como marca no INPI, e quem atua profissionalmente em artes cênicas costuma precisar do registro profissional (DRT). ' +
  'Mudar o nome no cartório tem regras próprias. Este aviso é só informativo: para decidir, converse com um advogado de sua confiança.';

// ── Mapeamento para o motor de nomes próximos (F1) ───────────────────────────

/** Imagem artística vira a afinidade de estilo que o motor já entende (DEV-302). */
const IMAGEM_PARA_ESTILO: Record<string, string> = {
  marcante: 'criatividade',
  sofisticada: 'elegancia_discreta',
  divertida: 'leve_acolhimento',
  misteriosa: 'elegancia_discreta',
  popular: 'leve_acolhimento',
};

/**
 * Forma curta, apelido e encurtamento liberados; sem teto de nível; sem restrição legal
 * (contratos seguem o nome civil, ver aviso). Zero bloqueio e nota mínima seguem valendo.
 * Usado pelo `decide-live` e pelo "Gerar outras opções" do chat. Os nomes artísticos
 * próximos e novos de verdade vêm do motor `products/nome-artistico` (DEV-321).
 */
export function profileToRankingOpcoesArtistico(
  profile: QuestionnaireProfile,
  extras?: Partial<RankingOpcoesPatch>
): RankingOpcoesPatch {
  const estilo = [
    ...new Set((profile.imagemArtistica ?? []).map((i) => IMAGEM_PARA_ESTILO[i]).filter(Boolean)),
  ];
  return {
    ondeVaiUsar: ['marca_autoria', 'presenca_digital'],
    sobrenomesObrigatorios:
      profile.sobrenomesObrigatorios.length > 0 ? profile.sobrenomesObrigatorios : undefined,
    sobrenomesExcluidos:
      profile.sobrenomesExcluidos.length > 0 ? profile.sobrenomesExcluidos : undefined,
    estiloPreferido: 'curto_direto',
    aceitaEncurtarOuApelido: true,
    assinaturaAtual: profile.nomeUsoBase?.trim() || undefined,
    restricaoDocumentosLegais: undefined,
    maxNivelGeracao: undefined,
    afinidades: {
      estilo: estilo.length > 0 ? estilo : undefined,
      area: 'autoestima_expressao',
      subfocos: ['voz_seguranca'],
    },
    manterPrimeiroNome: profile.preferenciasAssinatura?.includes('manter_primeiro_nome') || undefined,
    acentoNaAssinatura: profile.preferenciasAssinatura?.includes('sem_acento') ? 'prefere_sem' : undefined,
    prioridadeConflito: profile.tipoNomeArtistico === 'proximo' ? 'mudanca' : 'nota',
    ...extras,
  };
}

// ── Palpite ──────────────────────────────────────────────────────────────────

export interface PerfilArtisticoPalpite {
  areaArtistica?: string | null;
  areaArtisticaOutro?: string | null;
  detalheArtistico?: string[];
  generoPersona?: string | null;
  imagemArtistica?: string[];
  tipoNomeArtistico?: string | null;
  /** DEV-370: como chamam a pessoa no dia a dia (referência para as opções próximas). */
  nomeUso?: string | null;
  /** DEV-370: sobrenomes que a pessoa quer considerar nas opções próximas. */
  sobrenomesReferencia?: string[];
  preferenciasAssinatura?: string[];
  outrosUsos?: string[];
}

function listaPt(itens: string[]): string {
  return itens.length <= 1 ? (itens[0] ?? '') : `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`;
}

/** Profissão escrita como a pessoa diria, no gênero da persona (neutro: forma mais ampla). */
const PROFISSAO_POR_AREA: Record<Exclude<AreaArtistica, 'outra'>, { m: string; f: string; n: string }> = {
  cantor: { m: 'cantor', f: 'cantora', n: 'cantor ou cantora' },
  ator: { m: 'ator', f: 'atriz', n: 'ator ou atriz' },
  personagem: { m: 'personagem', f: 'personagem', n: 'personagem' },
  criador_conteudo: { m: 'criador de conteúdo', f: 'criadora de conteúdo', n: 'criador ou criadora de conteúdo' },
  escritor: { m: 'escritor', f: 'escritora', n: 'escritor ou escritora' },
  dj_produtor: { m: 'DJ e produtor musical', f: 'DJ e produtora musical', n: 'DJ e produtor ou produtora musical' },
};

/** Persona: drag, humor e as demais viram o próprio nome da atuação. */
const PROFISSAO_PERSONAGEM: Record<string, string> = {
  drag: 'drag',
  humor: 'humorista',
  infantil: 'personagem infantil',
  persona_digital: 'persona digital',
};

/** O efeito que cada imagem pede do nome, para fechar o retrato. */
const EFEITO_DA_IMAGEM: Record<string, string> = {
  marcante: 'ficar na memória logo de cara',
  sofisticada: 'transmitir classe',
  divertida: 'trazer leveza e simpatia',
  misteriosa: 'despertar curiosidade',
  popular: 'ser fácil de falar e de lembrar',
};

/** "cantora de pop e rock", "ator, com foco em comédia", "criador de conteúdo". */
export function profissaoArtistica(a: PerfilArtisticoPalpite): string {
  if (a.areaArtistica === 'outra') return a.areaArtisticaOutro?.trim() || 'artista';
  const area = a.areaArtistica as Exclude<AreaArtistica, 'outra'> | null | undefined;
  const formas = area ? PROFISSAO_POR_AREA[area] : undefined;
  if (!formas) return 'artista';
  const genero = a.generoPersona === 'feminino' ? 'f' : a.generoPersona === 'masculino' ? 'm' : 'n';
  const ids = a.detalheArtistico ?? [];
  if (area === 'personagem') {
    const tipos = ids.map((id) => PROFISSAO_PERSONAGEM[id]).filter((x): x is string => Boolean(x));
    return tipos.length > 0 ? listaPt(tipos) : formas[genero];
  }
  const detalhes = ids
    .map((id) => labelDetalheArtistico(a.areaArtistica, id)?.toLocaleLowerCase('pt-BR').replace(/\bmpb\b/g, 'MPB'))
    .filter((x): x is string => Boolean(x));
  if (detalhes.length === 0) return formas[genero];
  return area === 'cantor' ? `${formas[genero]} de ${listaPt(detalhes)}` : `${formas[genero]}, com foco em ${listaPt(detalhes)}`;
}

/**
 * Frases do retrato artístico (DEV-370): uma leitura do perfil, não uma lista de respostas.
 * Sem números, sem travessão, sem jargão e sem falar em assinatura.
 */
export function buildArtisticoPalpiteLines(a: PerfilArtisticoPalpite): string[] {
  const lines: string[] = [`Você procura um nome artístico para o seu trabalho como ${profissaoArtistica(a)}.`];

  const imagensIds = (a.imagemArtistica ?? []).filter((id) => labelImagemArtistica(id));
  const imagens = imagensIds.map((id) => labelImagemArtistica(id)!.toLowerCase());
  const som =
    a.generoPersona === 'feminino'
      ? 'feminino'
      : a.generoPersona === 'masculino'
        ? 'masculino'
        : a.generoPersona === 'neutro'
          ? 'neutro ou ambíguo'
          : null;
  if (imagens.length > 0 && som) {
    lines.push(`A imagem que você quer passar é ${listaPt(imagens)}, e o nome precisa soar ${som}.`);
  } else if (imagens.length > 0) {
    lines.push(`A imagem que você quer passar é ${listaPt(imagens)}.`);
  } else if (som) {
    lines.push(`O nome precisa soar ${som}.`);
  }

  const proximoTambem = a.tipoNomeArtistico === 'proximo' || a.tipoNomeArtistico === 'ambos';
  if (a.tipoNomeArtistico === 'proximo') lines.push('Você prefere um nome que parta do seu.');
  else if (a.tipoNomeArtistico === 'diferente') lines.push('Você quer um nome totalmente diferente do seu.');
  else if (a.tipoNomeArtistico === 'ambos') {
    lines.push('Você aceita tanto um nome próximo do seu quanto um totalmente diferente.');
  }

  const apelido = a.nomeUso?.trim();
  if (proximoTambem) {
    const sobrenomes = (a.sobrenomesReferencia ?? []).filter(Boolean);
    if (apelido && sobrenomes.length > 0) {
      lines.push(`Para as opções próximas, levo em conta que te chamam de ${apelido} e os sobrenomes ${listaPt(sobrenomes)}.`);
    } else if (apelido) {
      lines.push(`Para as opções próximas, levo em conta que te chamam de ${apelido}.`);
    } else if (sobrenomes.length > 0) {
      lines.push(`Para as opções próximas, levo em conta os sobrenomes ${listaPt(sobrenomes)}.`);
    }
    if (a.preferenciasAssinatura?.includes('manter_primeiro_nome')) {
      lines.push('Nas opções próximas, você quer manter o primeiro nome.');
    }
  } else if (apelido) {
    lines.push(`Hoje, te chamam de ${apelido}.`);
  }

  if (a.preferenciasAssinatura?.includes('sem_acento')) lines.push('Você prefere a grafia sem acento.');

  const rotuloDeUso: Record<string, string> = {
    empresa_cnpj: 'empresa ou CNPJ',
    contratos: 'contratos',
    redes_sociais: 'redes sociais',
    registro_marca: 'registro de marca',
    documentos: 'documentos',
  };
  const usos = (a.outrosUsos ?? []).map((id) => rotuloDeUso[id]).filter(Boolean);
  if (usos.length) lines.push(`Você também quer usar o nome em ${listaPt(usos)}.`);

  const efeitos = imagensIds.map((id) => EFEITO_DA_IMAGEM[id]).filter((x): x is string => Boolean(x));
  if (efeitos.length > 0) lines.push(`Então o nome certo para você precisa ${listaPt(efeitos)}.`);
  return lines;
}
