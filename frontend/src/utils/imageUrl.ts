const SAME_ORIGIN_MEDIA_PREFIXES = ['/api/images/', '/uploads/', '/catalog/', '/storage/'];

export function toSameOriginImageUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith('blob:') || url.startsWith('data:')) return url;
  try {
    const base =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'http://localhost';
    const parsed = new URL(url, base);
    if (SAME_ORIGIN_MEDIA_PREFIXES.some((prefix) => parsed.pathname.startsWith(prefix))) {
      return `${parsed.pathname}${parsed.search}`;
    }
    return url;
  } catch {
    return url;
  }
}
