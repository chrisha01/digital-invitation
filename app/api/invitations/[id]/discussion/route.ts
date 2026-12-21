import { eventPagesAllowed } from '@/lib/plan-caps';
import { NextResponse } from 'next/server';
import { canManage, isOwner } from '@/lib/access';
import { eventEditorUserFromRequest as currentUserFromRequest } from '@/lib/event-page-editor-auth';
import { verifyGuestToken } from '@/lib/guest-token';
import {
  discussionFor, REACTIONS, visibleDiscussionPosts,
  type DiscussionActor, type DiscussionPost, type DiscussionReaction, type GuestDiscussion,
} from '@/lib/guest-discussion';
import { newId } from '@/lib/defaults';
import { rateGate } from '@/lib/rate-limit';
import { getInvitation, mutateInvitation, ownerPlan } from '@/lib/store';
import type { Invitation } from '@/lib/types';
import { failsModerationFilter, moderationExcluded } from '@/lib/moderation';
import { hasContentRules } from '@/lib/content-rules';

export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string }> };
const headers = { 'cache-control': 'private, no-store', vary: 'Cookie, X-Gatherly-Guest-Id, X-Gatherly-Guest-Token' };
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers });
const missing = () => reply({ error: 'Discussion not available.' }, 404);
class DiscussionError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

async function context(request: Request, id: string) {
  const [invitation, user] = await Promise.all([getInvitation(id), currentUserFromRequest(request)]);
  if (!invitation || !eventPagesAllowed(await ownerPlan(invitation.ownerId))) return null;
  let actor: DiscussionActor | null = null;
  let owner = false;
  const guestId = request.headers.get('x-gatherly-guest-id');
  const token = request.headers.get('x-gatherly-guest-token');
  if (guestId || token) {
    if (!guestId || !await verifyGuestToken(id, guestId, token)) return null;
    const guest = invitation.guests.find(g => g.id === guestId);
    if (!guest) return null;
    actor = { key: 'guest:' + guest.id, name: guest.name, role: 'guest', guestId: guest.id };
  } else if (user && canManage(invitation, user)) {
    actor = { key: 'host:' + user.id, name: user.name, role: 'host' };
    owner = isOwner(invitation, user);
  }
  if (!actor || !allowed(invitation, actor)) return null;
  return { invitation, actor, owner };
}

function allowed(invitation: Invitation, actor: DiscussionActor) {
  if (actor.role === 'host') return true;
  const d = discussionFor(invitation.guestDiscussion);
  return Boolean(invitation.eventPage?.published) && d.enabled && Boolean(actor.guestId &&
    invitation.guests.some(g => g.id === actor.guestId) &&
    d.invitedGuestIds.includes(actor.guestId) && !d.blockedGuestIds.includes(actor.guestId));
}

const subjectKey = (key: string) => key.startsWith('host:') ? 'user:' + key.slice(5) : key;
async function projection(d: GuestDiscussion, actor: DiscussionActor, owner: boolean, invitation: Invitation) {
  const visible = visibleDiscussionPosts(d, actor);
  const excluded = await moderationExcluded('comment', invitation.id,
    visible.map(p => ({ id: p.id, subject: subjectKey(p.authorKey) })), subjectKey(actor.key));
  const posts = visible.filter(p => !excluded.has(p.id) && (!p.parentId || !excluded.has(p.parentId)));
  const lastRead = d.readAt[actor.key] ?? '';
  const unread = posts.filter(p => !p.deleted && !p.hidden && p.authorKey !== actor.key &&
    p.createdAt > lastRead && (actor.role === 'host' ||
      (d.watching ?? []).includes(actor.key) && p.visibility === 'group' || p.parentId && d.posts.some(root =>
      root.id === p.parentId && root.authorKey === actor.key))).length;
  return {
    enabled: d.enabled, role: actor.role, owner, unread, watching: (d.watching ?? []).includes(actor.key),
    posts: posts.map(p => ({
      id: p.id, authorName: p.authorName, authorRole: p.authorRole, body: p.deleted ? '' : p.body,
      createdAt: p.createdAt, parentId: p.parentId, visibility: p.visibility,
      pinned: Boolean(p.pinned), hidden: Boolean(p.hidden), deleted: Boolean(p.deleted),
      own: p.authorKey === actor.key,
      reactions: REACTIONS.map(emoji => ({
        emoji, count: (p.reactions ?? []).filter(r => r.emoji === emoji).length,
        active: (p.reactions ?? []).some(r => r.emoji === emoji && r.actor === actor.key),
      })),
    })),
    ...(owner ? {
      invitedGuestIds: d.invitedGuestIds, blockedGuestIds: d.blockedGuestIds,
      guests: invitation.guests.map(g => ({ id: g.id, name: g.name })),
    } : {}),
  };
}

export async function GET(request: Request, ctx: Context) {
  const { id } = await ctx.params;
  const access = await context(request, id);
  if (!access) return missing();
  return reply(await projection(discussionFor(access.invitation.guestDiscussion), access.actor, access.owner, access.invitation));
}

export async function POST(request: Request, ctx: Context) {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    return reply({ error: 'Send a JSON request.' }, 415);
  }
  const { id } = await ctx.params;
  const access = await context(request, id);
  if (!access) return missing();
  const gate = await rateGate(request, 'discussion:' + id + ':' + access.actor.key, 60, 600_000);
  if (!gate.ok) return gate.response;
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object') return reply({ error: 'Invalid action.' }, 400);
  const { actor, owner } = access;
  if (body.action === 'post' && !await hasContentRules(subjectKey(actor.key))) {
    return reply({ error: 'Accept the content rules before posting.', code: 'CONTENT_RULES_REQUIRED' }, 403);
  }
  try {
    const updated = await mutateInvitation(id, async (current, client) => {
      // Recheck grants while the invitation row is locked, including revocations.
      if (actor.role === 'host' && (current.ownerId !== access.invitation.ownerId ||
          (current.ownerId !== actor.key.slice(5) && !current.collaboratorAccountIds?.includes(actor.key.slice(5)))) ||
          !allowed(current, actor)) throw new DiscussionError('Access changed. Refresh the page.', 403);
      const d = current.guestDiscussion ??= discussionFor(undefined);
      const action = body.action;
      const requestedPostId = action === 'post' ? body.parentId : body.postId;
      if (typeof requestedPostId === 'string') {
        const excluded = await moderationExcluded('comment', id,
          d.posts.map(p => ({ id: p.id, subject: subjectKey(p.authorKey) })), subjectKey(actor.key), client);
        const requested = d.posts.find(p => p.id === requestedPostId);
        if (excluded.has(requestedPostId) || (requested?.parentId && excluded.has(requested.parentId))) {
          throw new DiscussionError('Message not found.', 404);
        }
      }
      if (action === 'settings') {
        if (!owner || current.ownerId !== actor.key.slice(5)) {
          throw new DiscussionError('Only the owner can change discussion access.', 403);
        }
        if (typeof body.enabled !== 'boolean' || !Array.isArray(body.invitedGuestIds)) throw new DiscussionError('Invalid settings.');
        const ids = new Set(current.guests.map(g => g.id));
        d.enabled = body.enabled;
        d.invitedGuestIds = [...new Set(body.invitedGuestIds.filter((x): x is string => typeof x === 'string' && ids.has(x)))];
      } else if (action === 'block' || action === 'unblock') {
        if (actor.role !== 'host' || typeof body.guestId !== 'string' || !current.guests.some(g => g.id === body.guestId)) {
          throw new DiscussionError('Guest not found.', 403);
        }
        d.blockedGuestIds = d.blockedGuestIds.filter(x => x !== body.guestId);
        if (action === 'block') d.blockedGuestIds.push(body.guestId);
      } else {
        if (!d.enabled) throw new DiscussionError('Discussion is paused.', 403);
        if (action === 'read') {
          d.readAt[actor.key] = new Date().toISOString();
        } else if (action === 'watch' && typeof body.enabled === 'boolean') {
          d.watching = (d.watching ?? []).filter(key => key !== actor.key);
          if (body.enabled) d.watching.push(actor.key);
        } else if (action === 'post') {
          const text = typeof body.text === 'string' ? body.text.trim() : '';
          if (!text || text.length > 1000) throw new DiscussionError('Write 1 to 1,000 characters.');
          if (failsModerationFilter(text)) throw new DiscussionError('Please revise this message before posting.');
          if (d.posts.length >= 500) throw new DiscussionError('This discussion has reached its message limit.', 409);
          let parent: DiscussionPost | undefined;
          if (body.parentId) {
            parent = visibleDiscussionPosts(d, actor).find(p => p.id === body.parentId && !p.parentId && !p.hidden);
            if (!parent || parent.deleted) throw new DiscussionError('This thread is unavailable.', 404);
          }
          const visibility = parent?.visibility ?? (body.private === true ? 'private' : 'group');
          if (!parent && visibility === 'private' && actor.role === 'host') throw new DiscussionError('Reply to a guest’s private question.');
          d.posts.push({
            id: newId('discussion'), authorKey: actor.key, authorName: actor.name,
            authorRole: actor.role, body: text, createdAt: new Date().toISOString(),
            visibility, ...(parent ? { parentId: parent.id } : {}),
          });
        } else {
          const post = visibleDiscussionPosts(d, actor).find(p => p.id === body.postId);
          if (!post || post.deleted) throw new DiscussionError('Message not found.', 404);
          if (action === 'delete' && post.authorKey === actor.key) {
            post.deleted = true; post.body = ''; post.reactions = []; post.pinned = false;
          } else if ((action === 'hide' || action === 'show' || action === 'pin' || action === 'unpin') && actor.role === 'host') {
            if (action === 'hide' || action === 'show') post.hidden = action === 'hide';
            else if (!post.parentId) post.pinned = action === 'pin';
          } else if (action === 'react' && REACTIONS.includes(body.emoji as DiscussionReaction)) {
            const existing = (post.reactions ?? []).find(r => r.actor === actor.key);
            post.reactions = (post.reactions ?? []).filter(r => r.actor !== actor.key);
            if (existing?.emoji !== body.emoji) post.reactions.push({ actor: actor.key, emoji: body.emoji as DiscussionReaction });
          } else throw new DiscussionError('Action not allowed.', 403);
        }
      }
    });
    if (!updated) return missing();
    return gate.applyCookie(reply(await projection(discussionFor(updated.guestDiscussion), actor, owner, updated)));
  } catch (error) {
    if (error instanceof DiscussionError) return reply({ error: error.message }, error.status);
    throw error;
  }
}
