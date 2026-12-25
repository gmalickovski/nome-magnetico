import { isDeepStrictEqual } from 'node:util';
import { dataPtValida } from '../../shared/interactive-engine/ramos/bebe';
import { nomesArtisticosPersistSchema, nomesBebePersistSchema, perfilChatSchema } from '../../shared/chat-analysis-persist';

function birthDate(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const date = iso ? `${iso[3]}/${iso[2]}/${iso[1]}` : value;
  return dataPtValida(date) ? date : null;
}

export function matchesPriorChatAnalysis(
  row: { data_nascimento?: unknown; frequencias_numeros?: unknown; social_name_inputs?: unknown },
  requested: {
    nome_social_principal?: string; nome_completo: string; data_nascimento: string;
    perfil_chat?: unknown; nomes_artisticos?: unknown; nomes_bebe?: unknown;
    area_foco?: string; onde_vai_usar?: string[];
    nomes_candidatos?: string[]; nomes_manuais?: string[];
    objetivo_apresentacao?: string; vibracoes_desejadas?: string; contexto_uso?: string;
    assinatura_atual?: string; aceita_encurtar_apelido?: boolean;
  },
): boolean {
  const freq = row.frequencias_numeros as {
    perfilChat?: unknown; nomesArtisticos?: unknown; nomesBebe?: unknown;
    rankingSomenteChat?: boolean;
    ranking?: { nomeNascimento?: string; dataNascimento?: string; areaFoco?: string; ondeVaiUsar?: string[];
      nomesCandidatos?: Array<{ nomeCompleto: string; origem?: string; origemSugerida?: string }> };
  } | null;
  const prior = freq?.ranking;
  const requestProfile = perfilChatSchema.safeParse(requested.perfil_chat);
  const savedProfile = perfilChatSchema.strict().safeParse(freq?.perfilChat);
  const date = birthDate(requested.data_nascimento);
  if (freq?.rankingSomenteChat !== true || !prior || !date || !requestProfile.success || !savedProfile.success
    || !requestProfile.data.motivo || !isDeepStrictEqual(requestProfile.data, savedProfile.data)
    || !requested.nome_completo.trim() || prior.nomeNascimento !== requested.nome_completo.trim()
    || birthDate(prior.dataNascimento) !== date || birthDate(row.data_nascimento) !== date
    || prior.areaFoco !== (requested.area_foco ?? null)
    || !isDeepStrictEqual(prior.ondeVaiUsar, requested.onde_vai_usar ?? [])) return false;
  if (!Array.isArray(prior.nomesCandidatos) || !requested.nomes_manuais) return false;
  const candidates = prior.nomesCandidatos;
  if (!requested.nomes_candidatos?.includes(requested.nome_social_principal ?? '')
    || candidates.some(c => !c || (c.origem !== 'manual' && c.origem !== 'gerado'
      && !(c.origem === undefined && c.origemSugerida === 'usuario')))
    || !isDeepStrictEqual(candidates.map(c => c.nomeCompleto), requested.nomes_candidatos)
    || !isDeepStrictEqual(candidates.filter(c => c.origem === 'manual').map(c => c.nomeCompleto), requested.nomes_manuais)) return false;
  if (requestProfile.data.motivo !== 'bebe') {
    const context = {
      nome_nascimento: requested.nome_completo,
      data_nascimento: row.data_nascimento,
      nomes_candidatos: requested.nomes_candidatos,
      onde_vai_usar: requested.onde_vai_usar ?? [],
      objetivo_apresentacao: requested.objetivo_apresentacao ?? null,
      vibracoes_desejadas: requested.vibracoes_desejadas ?? null,
      contexto_uso: requested.onde_vai_usar?.length
        ? requested.onde_vai_usar.join(', ') : requested.contexto_uso ?? null,
      assinatura_atual: requested.assinatura_atual?.trim() || null,
      aceita_encurtar_apelido: Boolean(requested.aceita_encurtar_apelido),
    };
    if (!Array.isArray(row.social_name_inputs) || row.social_name_inputs.length !== 1
      || !isDeepStrictEqual(row.social_name_inputs[0], context)) return false;
  }
  switch (requestProfile.data.motivo) {
    case 'artistico': {
      if (freq.nomesBebe || requested.nomes_bebe || !requestProfile.data.areaArtistica) return false;
      const prior = nomesArtisticosPersistSchema.safeParse(freq.nomesArtisticos);
      const next = nomesArtisticosPersistSchema.safeParse(requested.nomes_artisticos);
      return prior.success && next.success && next.data.escolhido === requested.nome_social_principal
        && isDeepStrictEqual(prior.data, next.data);
    }
    case 'bebe': {
      if (freq.nomesArtisticos || requested.nomes_artisticos || !requestProfile.data.bebeSituacao
        || requestProfile.data.bebeData !== date) return false;
      const prior = nomesBebePersistSchema.safeParse(freq.nomesBebe);
      const next = nomesBebePersistSchema.safeParse(requested.nomes_bebe);
      return prior.success && next.success && next.data.escolhido === requested.nome_social_principal
        && isDeepStrictEqual(prior.data, next.data);
    }
    default:
      return !freq.nomesArtisticos && !freq.nomesBebe && !requested.nomes_artisticos && !requested.nomes_bebe;
  }
}
