import { createHmac, randomBytes } from 'node:crypto';
import type { Invitation } from './types';
import { getPool } from './db';

const TICKET_LIFETIME_SECONDS = 120;

export type CameraTicket = {
  iss: 'gatherly';
  aud: 'gatherly-camera';
  invitationId: string;
  title: string;
  startsAt: string | null;
  issuedAt: number;
  expiresAt: number;
  nonce: string;
};

function integrationSecret(): string {
  const secret = process.env.CAMERA_INTEGRATION_SECRET?.trim();
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new Error('CAMERA_INTEGRATION_SECRET must be set to at least 32 characters.');
  }
  return secret;
}

function cameraOrigin(): string {
  const raw = process.env.CAMERA_PUBLIC_URL?.trim();
  if (!raw) throw new Error('CAMERA_PUBLIC_URL is not configured.');

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('CAMERA_PUBLIC_URL must be an absolute HTTP(S) URL.');
  }

  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash ||
    (process.env.NODE_ENV === 'production' && url.protocol !== 'https:')
  ) {
    throw new Error('CAMERA_PUBLIC_URL must be an HTTPS origin in production.');
  }
  return url.origin;
}

export function cameraServiceOrigin(): string {
  return cameraOrigin();
}

export function createCameraTicket(invitation: {
  id: string;
  title: string;
  event: Pick<Invitation['event'], 'title' | 'startsAt'>;
}): string {
  const now = Math.floor(Date.now() / 1000);
  const claims: CameraTicket = {
    iss: 'gatherly',
    aud: 'gatherly-camera',
    invitationId: invitation.id,
    title: (invitation.event.title || invitation.title || 'Gatherly event').trim().slice(0, 160),
    startsAt: invitation.event.startsAt || null,
    issuedAt: now,
    expiresAt: now + TICKET_LIFETIME_SECONDS,
    nonce: randomBytes(18).toString('base64url'),
  };
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  const signature = createHmac('sha256', integrationSecret()).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

export async function guestCameraUrl(invitationId: string): Promise<string | null> {
  const origin = process.env.CAMERA_PUBLIC_URL?.trim();
  if (!origin) return null;

  const { rows } = await getPool().query<{ short_code: string }>(
    'select short_code from camera_events where invitation_id = $1',
    [invitationId],
  );
  if (!rows[0]) return null;
  return `${cameraOrigin()}/e/${encodeURIComponent(rows[0].short_code)}`;
}
