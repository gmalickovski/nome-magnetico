/** Sort a copy by publication time, then canonical slug for equal timestamps. */
export function orderBlogPosts<T extends { published_at?: string | null; slug: string }>(posts: readonly T[]): T[] {
  const timestamp = (value?: string | null) => {
    const parsed = value ? Date.parse(value) : NaN;
    return Number.isFinite(parsed) ? parsed : Number.NEGATIVE_INFINITY;
  };
  return [...posts].sort((a, b) => timestamp(b.published_at) - timestamp(a.published_at)
    || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
}
