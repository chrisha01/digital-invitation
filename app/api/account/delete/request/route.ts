import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { sendAccountAction } from '@/lib/account-settings';
import { getPool } from '@/lib/db';
import { emailSetup, looksLikeEmail } from '@/lib/email';
import { readMobileInvitationBody } from '@/lib/mobile-invitation';
import { rateGate, rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

/** Public initiation only. The existing emailed, expiring confirmation token
 * authorizes deletion. Never disclose whether an account exists. */
export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  let sameOrigin = false;
  try { sameOrigin = Boolean(origin && host && new URL(origin).host === host); } catch {}
  const reply = (body: object, status = 200) => NextResponse.json(body, {
    status, headers: { 'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer' },
  });
  if (!sameOrigin || !request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    return reply({ error: 'This request is not allowed.' }, 403);
  }
  const gate = await rateGate(request, 'public-account-deletion', 10, 15 * 60_000);
  if (!gate.ok) return gate.response;
  const finish = (body: object, status = 200) => gate.applyCookie(reply(body, status));
  let raw: unknown;
  try { raw = await readMobileInvitationBody(request); } catch { return finish({ error: 'Invalid request.' }, 400); }
  const email = raw && typeof raw === 'object' && !Array.isArray(raw) && 'email' in raw && typeof raw.email === 'string'
    ? raw.email.trim().toLowerCase() : '';
  if (email.length > 254 || !looksLikeEmail(email)) return finish({ error: 'Enter a valid email address.' }, 400);
  if (!emailSetup().provider) return finish({ error: 'Email delivery is unavailable. Contact hello@withgatherly.com for help.' }, 503);

  // Bound mail sent to a single address even when requests come from many clients.
  const key = createHash('sha256').update(email).digest('hex');
  if (!(await rateLimit('delete-email:' + key, 3, 60 * 60_000)).ok) return finish({ ok: true });
  try {
    const { rows: [user] } = await getPool().query<{ id: string; email: string }>(
      'select id, email from users where email = $1', [email],
    );
    if (user) await sendAccountAction(user.id, 'delete', user.email);
  } catch {
    // Avoid leaking account existence or provider responses.
  }
  return finish({ ok: true });
}
