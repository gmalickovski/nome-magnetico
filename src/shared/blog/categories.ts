export const CATEGORIES = [
  { label: 'Todos os artigos', slug: '' },
  { label: 'Numerologia', slug: 'numerologia' },
  { label: 'Bloqueios Energéticos', slug: 'bloqueios' },
  { label: 'Nomes', slug: 'nomes' },
  { label: 'Desenvolvimento', slug: 'desenvolvimento' },
  { label: 'Nome Social', slug: 'nome-social' },
  { label: 'Espiritualidade', slug: 'espiritualidade' },
];

export const categoryLabels: Record<string, string> = Object.fromEntries(CATEGORIES.map(c => [c.slug, c.label]));
