export interface BlogAuthor {
  type: 'Person' | 'Organization';
  name: string;
}

export function resolveBlogAuthor(storedAuthor?: string | null): BlogAuthor {
  const name = storedAuthor?.trim() || 'Claudia Delanni Vitoria';
  return { type: name === 'Nome Magnético' ? 'Organization' : 'Person', name };
}
