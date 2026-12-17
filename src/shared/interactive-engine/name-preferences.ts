// Os ids antigos permanecem legíveis nas sessões salvas antes da divisão das perguntas.
export interface NamePreferences {
  manter?: string[];
  evitar?: string[];
  manterTexto?: string;
  evitarTexto?: string;
  sobrenomesRegistro?: string[];
}

export function cleanPreference(text = ''): string {
  return text.replace(/<[^>]*>/g, ' ').replace(/[<>\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
}

export function readPreferences(current?: NamePreferences, legacy?: string[]): NamePreferences {
  if (current || !legacy?.length) return current ?? {};
  return {
    manter: legacy.includes('manter_primeiro_nome') ? ['manter_primeiro_nome'] : ['nada_manter'],
    evitar: legacy.includes('sem_acento') ? ['sem_acento'] : ['nada_evitar'],
  };
}

const words = (text: string): string[] => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/\p{L}+/gu) ?? [];

const particles = new Set(['de', 'da', 'das', 'do', 'dos', 'e']);

export function registrationOptions(source: string): string[] {
  const tokens = source.normalize('NFC').match(/\p{L}+/gu) ?? [];
  return [...new Set(tokens.slice(1).filter(token => !particles.has(words(token)[0]!)))];
}

export function validRegistration(source: string, selected?: string[]): boolean {
  const available = registrationOptions(source).flatMap(words);
  return !selected || selected.every(word => available.includes(words(word)[0]!));
}

/** Preferências positivas só distinguem opções já elegíveis. */
export function keptFeatures(name: string, source: string, prefs?: NamePreferences, technique?: string, usage?: string): number {
  const selected = prefs?.manter ?? [];
  const original = words(source);
  const candidate = words(name);
  let matches = 0;
  if (selected.includes('manter_primeiro_nome') && candidate[0] === original[0]) matches++;
  if (selected.includes('apelido') && technique?.startsWith('apelido')) matches++;
  if (selected.includes('iniciais') && candidate.map(w => w[0]).join('') === original.map(w => w[0]).join('')) matches++;
  if (selected.some(option => ['familia', 'sobrenome'].includes(option)) && original.slice(1).some(w => w.length > 2 && candidate.includes(w))) matches++;
  if (selected.includes('nome_uso') && usage && words(usage).every(w => candidate.includes(w))) matches++;
  if (selected.includes('manter_outro') && words(prefs?.manterTexto ?? '').some(w => candidate.includes(w))) matches++;
  return matches;
}

export function acceptsName(name: string, source: string, prefs?: NamePreferences): boolean {
  if (!prefs) return true;
  const avoid = prefs.evitar ?? [];
  if (avoid.includes('sem_acento') && /\p{M}/u.test(name.normalize('NFD'))) return false;
  const tokens = words(name);
  if (words(prefs.evitarTexto ?? '').some(word => word.length >= 3 && tokens.includes(word))) return false;
  const original = words(source);
  if (avoid.includes('tirar_sobrenome') && (prefs.sobrenomesRegistro ?? registrationOptions(source)).some(word => !tokens.includes(words(word)[0]!))) return false;
  if (avoid.includes('letra_dobrada')) {
    for (const token of tokens) {
      for (const pair of token.matchAll(/(\p{L})\1/gu)) {
        if (!original.some(word => word.includes(pair[0]))) return false;
      }
    }
  }
  return true;
}

export const KEEP_OPTIONS = {
  manter_primeiro_nome: 'Meu primeiro nome', apelido: 'Um apelido meu', iniciais: 'As iniciais do meu nome',
  familia: 'Um sobrenome da família', som: 'Uma letra ou som que eu gosto', palavra: 'Uma palavra que tem a ver comigo',
  sobrenome: 'Um sobrenome específico', nome_uso: 'O jeito que já me chamam',
  nada_manter: 'Nada em especial', manter_outro: 'Outra coisa (escrever)',
};
export const AVOID_OPTIONS = {
  sem_acento: 'Acento', dificil: 'Nome difícil de pronunciar', comum: 'Nome muito comum',
  idioma: 'Nome em outro idioma', famoso: 'Parecido com alguém famoso', tirar_sobrenome: 'Tirar um sobrenome',
  letra_dobrada: 'Letra dobrada', nada_evitar: 'Nada a evitar', evitar_outro: 'Outra coisa (escrever)',
};

export function preferenceQuestion(keep: boolean, artistic: boolean, different: boolean) {
  const labels: Record<string, string> = keep ? KEEP_OPTIONS : AVOID_OPTIONS;
  let ids: string[];
  let prompt: string;
  if (keep) {
    ids = artistic ? (different ? ['som', 'palavra'] : ['manter_primeiro_nome', 'apelido', 'iniciais', 'familia'])
      : ['manter_primeiro_nome', 'sobrenome', 'nome_uso'];
    ids.push('nada_manter', 'manter_outro');
    prompt = artistic ? (different ? 'Tem algum som, letra ou ideia que você quer no nome artístico?' : 'O que do seu nome você quer levar para o nome artístico?') : 'O que você quer manter no seu nome?';
  } else {
    ids = artistic ? ['sem_acento', 'dificil', 'comum', 'idioma', 'famoso'] : ['sem_acento', 'tirar_sobrenome', 'letra_dobrada'];
    ids.push('nada_evitar', 'evitar_outro');
    prompt = artistic ? 'O que você não quer no seu nome artístico?' : 'O que você quer evitar no novo nome?';
  }
  return { prompt, mode: 'multi' as const, allowOther: true, otherMaxLength: 80,
    staticOptions: ids.map(id => ({ id, label: labels[id]! })) };
}
