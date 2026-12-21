import { randomUUID } from 'node:crypto';
import { getPool } from './db';
import type { PoolClient } from 'pg';
import { canManage } from './access';
import { currentUserFromRequest, mobileUserFromRequest } from './auth';
import { verifyGuestToken } from './guest-token';
import { isPublicEventPageSection } from './event-page-access';
import { eventPagesAllowed } from './plan-caps';
import { getInvitation, ownerPlan } from './store';

export type ModerationTarget = 'event' | 'comment' | 'photo' | 'moment';
export const moderationReasons = ['spam', 'harassment', 'sexual', 'privacy', 'other'] as const;

/** A small baseline filter. Reports and operator review handle context and other languages. */
export function failsModerationFilter(text: string) {
  const normalized = text.normalize('NFKC').toLowerCase();
  return /\b(?:fuck(?:ing|er|ed|s)?|motherfucker|cunt|cocksucker)\b/i.test(normalized) ||
    (normalized.match(/https?:\/\//g)?.length ?? 0) > 2;
}

export async function moderationActor(request: Request, invitationId?: string) {
  const guestId = request.headers.get('x-gatherly-guest-id');
  const token = request.headers.get('x-gatherly-guest-token');
  if (guestId || token) {
    if (!invitationId || !guestId || !await verifyGuestToken(invitationId, guestId, token)) return null;
    const invitation = await getInvitation(invitationId);
    if (invitation?.guests.some(g => g.id === guestId)) return { key: 'guest:' + guestId, user: null, guestId };
    return null;
  }
  const user = await mobileUserFromRequest(request) ?? await currentUserFromRequest(request);
  if (user) return { key: 'user:' + user.id, user, guestId: undefined };
  return null;
}

/** Resolve the subject from authorized server records. Never accept a subject ID from the client. */
export async function moderationSubject(
  actor: NonNullable<Awaited<ReturnType<typeof moderationActor>>>,
  type: ModerationTarget, invitationId: string, targetId: string,
): Promise<{ key: string; label: string } | null> {
  const inv = await getInvitation(invitationId);
  if (!inv || !await eventPagesAllowed(await ownerPlan(inv.ownerId))) return null;
  const page = inv.eventPage?.published;
  const host = canManage(inv, actor.user);
  const publicPage = page?.visibility === 'public';
  const invited = Boolean(actor.guestId && inv.guests.some(g => g.id === actor.guestId));
  let key: string | undefined;
  let label = 'Event host';
  if (type === 'event' && targetId === invitationId && publicPage) {
    key = inv.ownerId ? 'user:' + inv.ownerId : undefined;
  } else if (type === 'photo' && page && ((publicPage && isPublicEventPageSection(page, 'gallery')) ||
      host || (invited && !page.hiddenSections?.includes('gallery')))) {
    if (page.gallery?.some(p => p.id === targetId)) key = inv.ownerId ? 'user:' + inv.ownerId : undefined;
    label = 'Gallery contributor';
  } else if (type === 'comment') {
    const d = inv.guestDiscussion;
    const guestAccess = Boolean(page && invited && d?.enabled && d.invitedGuestIds.includes(actor.guestId!) && !d.blockedGuestIds.includes(actor.guestId!));
    if (!host && !guestAccess) return null;
    const post = d?.posts.find(p => p.id === targetId && !p.deleted && (host || !p.hidden));
    const root = post?.parentId ? d?.posts.find(p => p.id === post.parentId) : post;
    if (!post || !root || (!host && root.visibility === 'private' && root.authorKey !== actor.key)) return null;
    key = post.authorKey.startsWith('host:') ? 'user:' + post.authorKey.slice(5) : post.authorKey;
    label = 'Discussion participant';
  } else if (type === 'moment' && (host || invited)) {
    if (!/^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(targetId)) return null;
    const { rows } = await getPool().query<{ guest_id: string }>(
      'select p.guest_id from camera_photos p join camera_events e on e.id = p.event_id where e.invitation_id = $1 and p.id = $2 and p.removed_at is null',
      [invitationId, targetId],
    );
    if (rows[0]) key = 'moment:' + invitationId + ':' + rows[0].guest_id;
    label = 'Photo contributor';
  }
  return key && key !== actor.key ? { key, label } : null;
}

export async function submitModerationReport(actor: string, subject: string, type: ModerationTarget,
  invitationId: string, targetId: string, reason: string, details: string) {
  await getPool().query(
    `insert into moderation_reports (id, reporter_key, subject_key, target_type, invitation_id, target_id, reason, details)
     values ($1,$2,$3,$4,$5,$6,$7,$8) on conflict (reporter_key, target_type, invitation_id, target_id) do nothing`,
    [randomUUID(), actor, subject, type, invitationId, targetId, reason, details],
  );
}

export async function blockModerationSubject(actor: string, subject: string, label: string) {
  const { rows } = await getPool().query<{ id: string }>(
    `insert into moderation_blocks (id, blocker_key, subject_key, label) values ($1,$2,$3,$4)
     on conflict (blocker_key, subject_key) do update set label=excluded.label returning id`,
    [randomUUID(), actor, subject, label],
  );
  return rows[0].id;
}

export async function moderationVisibility(type: ModerationTarget, invitationId: string, targetId: string, subject?: string, actor?: string) {
  const { rows } = await getPool().query<{ hidden: boolean; blocked: boolean }>(
    `select exists(select 1 from moderation_reports where target_type=$1 and invitation_id=$2 and target_id=$3 and status='actioned') as hidden,
      exists(select 1 from moderation_blocks where blocker_key=$4 and subject_key=$5) as blocked`,
    [type, invitationId, targetId, actor ?? null, subject ?? null],
  );
  return Boolean(rows[0]?.hidden || rows[0]?.blocked);
}

/** Project content for a viewer without disclosing block relationships. */
export async function moderationExcluded(type: ModerationTarget, invitationId: string,
  subjects: { id: string; subject?: string }[], actor?: string, client?: PoolClient): Promise<Set<string>> {
  const { rows } = await (client ?? getPool()).query<{ target_id: string }>(
    `select target_id from moderation_reports
      where target_type = $1 and invitation_id = $2 and status = 'actioned'
     union
     select entry.id from jsonb_to_recordset($3::jsonb) as entry(id text, subject text)
       join moderation_blocks b on b.subject_key = entry.subject and b.blocker_key = $4`,
    [type, invitationId, JSON.stringify(subjects), actor ?? null],
  );
  return new Set(rows.map(row => row.target_id));
}

/** Resolve camera contributors using full server-side IDs, never the shortened display IDs. */
export async function excludedMomentPhotos(invitationId: string, actor: string): Promise<Set<string>> {
  const { rows } = await getPool().query<{ id: string }>(
    `select p.id::text as id from camera_photos p join camera_events e on e.id=p.event_id
      where e.invitation_id=$1 and (
        exists (select 1 from moderation_reports r where r.target_type='moment'
          and r.invitation_id=$1 and r.target_id=p.id::text and r.status='actioned')
        or exists (select 1 from moderation_blocks b where b.blocker_key=$2
          and b.subject_key='moment:' || $1 || ':' || p.guest_id::text))`,
    [invitationId, actor],
  );
  return new Set(rows.map(row => row.id));
}
