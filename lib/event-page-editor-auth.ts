import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { currentUserFromRequest, getUserById, sessionCookieOptions, sessionSecret, type SessionUser } from './auth';

export const EDITOR_COOKIE = 'gatherly_event_editor';
export const EDITOR_SESSION_SECONDS = 3600;

async function signature(payload: string) {
  return createHmac('sha256', await sessionSecret()).update('event-editor:' + payload).digest('base64url');
}

export async function issueEditorSession(user: SessionUser, invitationId: string) {
  const payload = Buffer.from(JSON.stringify({ uid: user.id, sv: user.sessionVersion, id: invitationId,
    exp: Date.now() + EDITOR_SESSION_SECONDS * 1000, nonce: randomBytes(16).toString('base64url') })).toString('base64url');
  return payload + '.' + await signature(payload);
}

async function readEditorSession(token?: string) {
  if (!token || token.length > 4096) return null;
  const [payload, sig, extra] = token.split('.');
  if (!payload || !sig || extra || !/^[\w-]+$/.test(payload)) return null;
  try {
    const expected = Buffer.from(await signature(payload));
    const supplied = Buffer.from(sig);
    if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return null;
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      uid?: string; sv?: string; id?: string; exp?: number;
    };
    if (!data.uid || !data.sv || !data.id || !Number.isSafeInteger(data.exp) || Date.now() >= data.exp!) return null;
    const user = await getUserById(data.uid);
    return user && user.sessionVersion === data.sv ? { user, invitationId: data.id } : null;
  } catch { return null; }
}

/** Resolve a limited editor session only for its own invitation. */
export async function editorUserFromRequest(request: Request, invitationId?: string) {
  if (!invitationId) return null;
  const token = request.headers.get('cookie')?.split(';').map(part => part.trim())
    .find(part => part.startsWith(EDITOR_COOKIE + '='))?.slice(EDITOR_COOKIE.length + 1);
  const session = await readEditorSession(token);
  return session?.invitationId === invitationId ? session.user : null;
}

export function editorCookieOptions() {
  return { ...sessionCookieOptions(), maxAge: EDITOR_SESSION_SECONDS };
}

export async function editorUserForPage(id: string) {
  const session = await readEditorSession((await cookies()).get(EDITOR_COOKIE)?.value);
  return session?.invitationId === id ? session.user : null;
}

/** Use only on the editor's API routes. Ordinary web and admin routes never accept this cookie. */
export async function eventEditorUserFromRequest(request: Request) {
  const webUser = await currentUserFromRequest(request);
  if (webUser) return webUser;
  const token = request.headers.get('cookie')?.split(';').map(part => part.trim())
    .find(part => part.startsWith(EDITOR_COOKIE + '='))?.slice(EDITOR_COOKIE.length + 1);
  const session = await readEditorSession(token);
  if (!session) return null;
  const path = new URL(request.url).pathname;
  const scoped = [
    `/api/invitations/${encodeURIComponent(session.invitationId)}/event-page`,
    `/api/invitations/${encodeURIComponent(session.invitationId)}/discussion`,
    `/api/event-pages/${encodeURIComponent(session.invitationId)}/requests`,
  ];
  if (scoped.includes(path) || path === '/api/uploads' || path === '/api/gift-link-preview' ||
      path.startsWith('/api/images/invitations/')) return session.user;
  return null;
}
