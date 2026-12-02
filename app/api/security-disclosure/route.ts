export const dynamic = 'force-dynamic';

const responseHeaders = {
  'Content-Type': 'text/plain; charset=utf-8',
  'Cache-Control': 'no-store',
};

function reportingAddress(value: string | undefined): string | null {
  if (!value || value.length > 254) return null;
  const match = value.match(/^([a-z0-9!_+%.-]{1,64})@([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+)$/i);
  if (!match || match[0] !== value) return null;
  const [, local, domain] = match;
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return null;
  return `${encodeURIComponent(local)}@${domain}`;
}

function expiry(value: string | undefined): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const iso = `${value}T00:00:00Z`;
  const time = Date.parse(iso);
  if (!Number.isFinite(time) || time <= Date.now() || new Date(time).toISOString().slice(0, 10) !== value) return null;
  return iso;
}

/** security.txt publishes no address until the operator deliberately sets it. */
export function GET() {
  const contact = reportingAddress(process.env.SECURITY_CONTACT_EMAIL);
  const expires = expiry(process.env.SECURITY_CONTACT_EXPIRES);
  if (!contact || !expires) return new Response('Not found\n', { status: 404, headers: responseHeaders });
  return new Response(`Contact: mailto:${contact}\nExpires: ${expires}\n`, { headers: responseHeaders });
}
