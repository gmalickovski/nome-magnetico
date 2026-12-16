export function resolveCanonicalUrl(requestUrl: URL, siteOrigin: string, withoutTrailingSlash = false): URL {
  if (!withoutTrailingSlash) return new URL(requestUrl.pathname, siteOrigin);

  const canonicalUrl = new URL(siteOrigin);
  canonicalUrl.pathname = requestUrl.pathname.replace(/\/+$/, '') || '/';
  return canonicalUrl;
}
