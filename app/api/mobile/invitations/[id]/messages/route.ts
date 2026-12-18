import { NextResponse } from 'next/server';
import { canManage } from '@/lib/access';
import { mobileUserFromRequest } from '@/lib/auth';
import { appOrigin } from '@/lib/app-origin';
import { emailRecipients, emailSetup } from '@/lib/email';
import { sendInvitationEmail } from '@/lib/invitation-email';
import { getInvitation } from '@/lib/store';
import type { TextAudience } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
const headers = { 'cache-control': 'private, no-store' };
type Context = { params: Promise<{ id: string }> };
const audiences: TextAudience[] = ['attending', 'pending', 'all'];

async function readPayload(request: Request): Promise<Record<string, unknown> | null> {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 24 * 1024) { await reader.cancel(); return null; }
      chunks.push(Buffer.from(value));
    }
    const value: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
    return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
  } catch { return null; }
  finally { reader.releaseLock(); }
}

function reply(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers });
}

export async function GET(request: Request, context: Context) {
  try {
    const user = await mobileUserFromRequest(request);
    if (!user) return reply('Sign in again to continue.', 401);
    const { id } = await context.params;
    const invitation = await getInvitation(id);
    if (!invitation || !canManage(invitation, user)) return reply('Invitation not found.', 404);
    const counts = Object.fromEntries(audiences.map(audience => [audience, emailRecipients(invitation.guests, audience).length]));
    const history = (invitation.emails ?? []).filter(blast => !blast.kind).slice(-20).reverse().map(blast => ({
      id: blast.id, subject: blast.subject, sentAt: blast.sentAt, status: blast.status,
      recipients: blast.recipients, delivered: blast.delivered, failed: blast.failed, unknown: blast.unknown ?? 0,
    }));
    return NextResponse.json({ counts, available: Boolean(emailSetup().provider), linksAvailable: Boolean(appOrigin()), history }, { headers });
  } catch { return reply('Messages are temporarily unavailable.', 503); }
}

export async function POST(request: Request, context: Context) {
  try {
    const user = await mobileUserFromRequest(request);
    if (!user) return reply('Sign in again to continue.', 401);
    const { id } = await context.params;
    const invitation = await getInvitation(id);
    if (!invitation || !canManage(invitation, user)) return reply('Invitation not found.', 404);
    const input = await readPayload(request);
    if (!input || input.confirmed !== true || typeof input.subject !== 'string' ||
        typeof input.body !== 'string' || !audiences.includes(input.audience as TextAudience) ||
        typeof input.includeLink !== 'boolean') return reply('Confirm the message before sending.', 400);
    const subject = input.subject.trim();
    const body = input.body.trim();
    if (!subject || subject.length > 140 || /[\r\n]/.test(subject) || !body || body.length > 4000) {
      return reply('Enter a subject and message within the limits.', 400);
    }
    if (!emailSetup().provider) return reply('Email sending is not configured yet.', 503);
    const validated = new Request(request.url, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ subject, body, audience: input.audience, includeLink: input.includeLink }),
    });
    const result = await sendInvitationEmail(validated, id, user);
    const data = await result.json() as {
      error?: string; sent?: number; unknown?: number; failed?: number; recipients?: number;
    };
    return NextResponse.json({
      ...(data.error ? { error: data.error } : {}),
      sent: data.sent ?? 0, unknown: data.unknown ?? 0, failed: data.failed ?? 0, recipients: data.recipients ?? 0,
    }, { status: result.status, headers });
  } catch {
    // A provider may already have accepted a submission. The client must check history before retrying.
    return reply('Sending could not be confirmed. Check message history before trying again.', 503);
  }
}
