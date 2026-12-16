export interface BlogAuthor {
  type: 'Person' | 'Organization';
  name: string;
}

export function resolveBlogAuthor(storedAuthor?: string | null): BlogAuthor {
  const name = storedAuthor?.trim() || 'Claudia Delanni Vitoria';
  return { type: name === 'Nome Magnético' ? 'Organization' : 'Person', name };
}

/** Only the blog's editor has this profile on the site. */
export function blogAuthorBioHref(author: BlogAuthor): string | undefined {
  return author.type === 'Person' && author.name === resolveBlogAuthor().name
    ? '/blog/sobre#autora'
    : undefined;
}
