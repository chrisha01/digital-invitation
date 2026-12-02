/** Email containing credentials must never use the inbound request's origin. */
export function authEmailOrigin(): string | null {
  const raw = process.env.APP_URL?.trim();
  try {
    const url = new URL(raw ?? '');
    const originOnly = raw === url.origin || raw === `${url.origin}/`;
    const localDev = process.env.NODE_ENV === 'development' && url.protocol === 'http:' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    return originOnly && (url.protocol === 'https:' || localDev) ? url.origin : null;
  } catch {
    return null;
  }
}
