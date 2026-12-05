/**
 * Lista única de acentos que os geradores de sugestão testam (DEV-385).
 *
 * Tabela de conversão (CLAUDE.md): agudo +2, til +3, grave ×2, trema ×2, circunflexo +7.
 * Dia a dia (`nome-social.ts` e `harmonization.ts`), artístico (`proximos.ts`) e bebê (que reaproveita
 * o motor do Nome Social para o nome registrado) leem esta lista.
 *
 * Decisão do Guilherme (05/12/2026): entram grave e trema. O anel ° e o apóstrofo continuam
 * FORA das sugestões (o cálculo ainda os lê quando a pessoa digita).
 *
 * Todos os acentos entram sempre. Quem consome ordena pelo custo de distorção visual e fonética
 * (`distorcao-acento.ts`): agudo, til e circunflexo na tônica primeiro, grave depois, trema por último.
 * O circunflexo em "a" (â) fica fora, como já estava no Nome Social: não é grafia natural no fim
 * das palavras e deslocaria as sugestões que o produto já entrega.
 */

export const ACENTOS_SUGESTAO_LOWER: Readonly<Record<string, readonly string[]>> = {
  a: ['á', 'ã', 'à', 'ä'],
  e: ['é', 'ê', 'è', 'ë'],
  i: ['í', 'ì', 'ï'],
  o: ['ó', 'ô', 'õ', 'ò', 'ö'],
  u: ['ú', 'ù', 'ü'],
};

export const ACENTOS_SUGESTAO_UPPER: Readonly<Record<string, readonly string[]>> = Object.fromEntries(
  Object.entries(ACENTOS_SUGESTAO_LOWER).map(([k, v]) => [k.toUpperCase(), v.map((c) => c.toUpperCase())]),
);

/** Todas as vogais acentuadas que as sugestões podem gerar (e que o nome de nascimento pode trazer). */
export const VOGAIS_ACENTUADAS_SUGESTAO = Object.values(ACENTOS_SUGESTAO_LOWER).flat().join('');

/** Qualquer vogal com acento da tabela (inclui î, û e o anel å, que podem vir no nome de nascimento). */
export const REGEX_VOGAL_ACENTUADA = /[áàäãâåéèëêíìïîóòöõôúùüûÁÀÄÃÂÅÉÈËÊÍÌÏÎÓÒÖÕÔÚÙÜÛ]/g;
export const REGEX_VOGAL_ACENTUADA_INICIAL = /^[áàäãâåéèëêíìïîóòöõôúùüûÁÀÄÃÂÅÉÈËÊÍÌÏÎÓÒÖÕÔÚÙÜÛ]/;

/** Acentos possíveis para uma letra, na ordem de preferência. Vazio se não for vogal sem acento. */
export function acentosParaLetra(ch: string): readonly string[] {
  return (ch === ch.toUpperCase() ? ACENTOS_SUGESTAO_UPPER[ch] : ACENTOS_SUGESTAO_LOWER[ch]) ?? [];
}

/**
 * Acentos permitidos nas combinações de 2 acentos (V2/V3 do Nome Social): só as formas naturais
 * (agudo, til, circunflexo). Grave e trema valem como acento único; em pares o número de
 * candidatos explodiria e a geração ficaria lenta.
 */
export function acentosParaLetraEmPares(ch: string): readonly string[] {
  return acentosParaLetra(ch).filter((a) => /[\u0301\u0302\u0303]/.test(a.normalize('NFD')));
}
