export function coverAlt(post: { cover_alt?: string | null; description?: string | null; title: string }): string {
  return post.cover_alt?.trim() || post.description?.trim() || post.title;
}
