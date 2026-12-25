interface ArtisticLaunchCopyInput {
  name: string;
  confirmedArea?: string | null;
  confirmedStyles?: readonly string[];
  confirmedImages?: readonly string[];
}

const BIO_LIMIT = 150;
const LINE_LIMIT = 120;

function clean(value: string | null | undefined): string {
  return (value ?? '').replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim();
}

function firstShort(values: readonly string[] = []): string | undefined {
  const text = values.map(clean).find(Boolean);
  return text && Array.from(text).length <= 42 ? text : undefined;
}

function bounded(fallback: string, candidates: readonly (string | undefined)[], limit: number): string {
  const complete = candidates.find((value) => value && Array.from(value).length <= limit);
  if (complete) return complete;
  const chars = Array.from(fallback);
  return chars.length <= limit ? fallback : chars.slice(0, limit - 1).join('').trimEnd() + '…';
}

/** Ready-to-edit copy. Feed only labels explicitly recorded in the analysis. */
export function buildArtisticLaunchCopy(input: ArtisticLaunchCopyInput): {
  bios: readonly [string, string];
  launchLine: string;
} {
  const name = clean(input.name) || 'Nome artístico';
  const area = firstShort([input.confirmedArea ?? '']);
  const style = firstShort(input.confirmedStyles);
  const image = firstShort(input.confirmedImages);
  const identity = area ? `${name} · ${area}` : name;
  const context = [style && `Estilo: ${style}`, image && `Imagem: ${image}`].filter(Boolean).join(' · ');
  return {
    bios: [
      bounded(`Projetos de ${name}`, [`${identity} | Projetos e trabalhos`, `${name} | Projetos e trabalhos`], BIO_LIMIT),
      bounded(`Trabalhos de ${name}`, [context ? `${identity} | ${context}` : undefined, `Trabalhos e novidades de ${identity}`, `Trabalhos de ${name}`], BIO_LIMIT),
    ],
    launchLine: bounded(`Nome artístico: ${name}`, [`Apresento meu nome artístico: ${name}.`, `Nome artístico: ${name}`], LINE_LIMIT),
  };
}
