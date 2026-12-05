/**
 * Custo de distorção de um acento adicionado a uma palavra (DEV-385).
 *
 * As sugestões testam todos os acentos da tabela (agudo, til, circunflexo, grave, trema), mas nem
 * todos distorcem o nome igual. O custo mede quanto a palavra muda para quem lê e para quem fala:
 *
 *  - Visual: agudo, til e circunflexo são acentos de uso corrente no português (0). O grave só
 *    aparece em contração ("à") e destoa em nome próprio (2). O trema saiu do português em 2009 e
 *    lembra grafia estrangeira (3).
 *  - Fonético: o acento cai na vogal tônica da palavra (0), que só confirma a pronúncia, ou em
 *    outra vogal (1), que sugere deslocar a sílaba forte ("Paula" lido como "Paulá").
 *
 * O til nasaliza a vogal e soma 1 de fonética. O custo soma tudo (0 a 5). Quem consome soma o custo ao nível de geração: a forma que menos
 * distorce vem antes. Grave e trema entram no ranking, mas só viram Principal sem opção natural.
 */

const VOGAIS = 'aeiou';
const COM_ACENTO = /[áàâãäéèêëíìîïóòôõöúùûü]/;

const CUSTO_VISUAL: Readonly<Record<string, number>> = {
  [String.fromCharCode(0x301)]: 0, // agudo
  [String.fromCharCode(0x302)]: 0, // circunflexo
  [String.fromCharCode(0x303)]: 0, // til
  [String.fromCharCode(0x300)]: 2, // grave
  [String.fromCharCode(0x308)]: 3, // trema
};

function base(ch: string): string {
  return ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/** Índice da vogal tônica de uma palavra (heurística do português). -1 se não houver vogal. */
export function indiceVogalTonica(palavra: string): number {
  const w = palavra.toLowerCase();
  const marcada = w.search(COM_ACENTO);
  if (marcada >= 0) return marcada;

  // Núcleos: grupos de vogais seguidas. O "u" de qu/gu antes de e/i é mudo.
  const nucleos: Array<{ ini: number; fim: number }> = [];
  for (let i = 0; i < w.length; i++) {
    if (!VOGAIS.includes(w[i]!)) continue;
    if (w[i] === 'u' && /[qg]/.test(w[i - 1] ?? '') && /[ei]/.test(w[i + 1] ?? '')) continue;
    const ult = nucleos[nucleos.length - 1];
    if (ult && ult.fim === i - 1) ult.fim = i;
    else nucleos.push({ ini: i, fim: i });
  }
  if (nucleos.length === 0) return -1;

  const vogalDoNucleo = (n: { ini: number; fim: number }) => {
    const t = w.slice(n.ini, n.fim + 1);
    // Ditongo crescente (ua, ie, io…) e "ui"/"iu": a tônica é a segunda vogal.
    return t.length > 1 && 'iu'.includes(t[0]!) ? n.ini + 1 : n.ini;
  };

  // Terminação -ia, -io, -ie, -ua, -uo sem acento: hiato, tônica no i/u ("Maria", "Rua").
  const hiato = w.match(/[^aeiouqg]([iu])[aeo]$/);
  if (hiato) return w.length - 2;

  // Terminações -ski/-sky (nomes de origem eslava) são paroxítonas, ao contrário de -i do português.
  const oxitona = !/sk[iy]$/.test(w) && (/(i|u|l|r|z|x|im|um|is|us|ins|uns)$/.test(w) || /[aeo]u$/.test(w));
  const alvo = oxitona || nucleos.length === 1 ? nucleos[nucleos.length - 1]! : nucleos[nucleos.length - 2]!;
  return vogalDoNucleo(alvo);
}

/**
 * Custo do(s) acento(s) novos de `variante` em relação a `original` (mesma palavra, mesmo tamanho).
 * Letras iguais não custam nada.
 */
export function custoAcentoPalavra(original: string, variante: string): number {
  if (original === variante) return 0;
  const o = [...original];
  const v = [...variante];
  if (o.length !== v.length) return 0;
  const tonica = indiceVogalTonica(original);
  let custo = 0;
  for (let i = 0; i < v.length; i++) {
    if (o[i] === v[i] || base(o[i]!) !== base(v[i]!)) continue;
    const marca = v[i]!.normalize('NFD').slice(1);
    // O til nasaliza a vogal (Ana vira Anã): custa 1 de fonética mesmo na tônica.
    const nasaliza = marca === String.fromCharCode(0x303) ? 1 : 0;
    custo += (CUSTO_VISUAL[marca] ?? 2) + (i === tonica ? 0 : 1) + nasaliza;
  }
  return custo;
}

/** Custo de um nome inteiro, palavra por palavra. Estruturas diferentes (palavras a mais) custam 0. */
export function custoAcentos(original: string, variante: string): number {
  const o = original.trim().split(/\s+/);
  const v = variante.trim().split(/\s+/);
  if (o.length !== v.length) return 0;
  return v.reduce((s, p, i) => s + custoAcentoPalavra(o[i]!, p), 0);
}

/**
 * Grave e trema fora do português corrente: a sugestão com um deles é válida e entra no ranking, mas
 * só vira a principal quando não há opção com grafia natural (agudo, til, circunflexo).
 */
export function temAcentoForaDoPortugues(original: string, variante: string): boolean {
  const o = [...original];
  const v = [...variante];
  if (o.length !== v.length) return false;
  return v.some((c, i) => {
    if (o[i] === c || base(o[i]!) !== base(c)) return false;
    const marca = c.normalize('NFD').slice(1);
    return marca === String.fromCharCode(0x300) || marca === String.fromCharCode(0x308);
  });
}
