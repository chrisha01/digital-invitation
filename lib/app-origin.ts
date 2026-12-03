/**
 * Never build a link or redirect from a host taken from the incoming request:
 * an attacker who can set it can point a one-time token at their own server.
 * Returns null instead of guessing when the configured origin is unusable.
 */
export function appOrigin(): URL | null {
  try {
    const base = new URL(process.env.APP_URL?.trim() || 'https://withgatherly.com');
    if (base.protocol !== 'https:' || base.username || base.password) return null;
    return base;
  } catch {
    return null;
  }
}
