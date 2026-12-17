/** Discussion data stays on the host-owned invitation document. Never include
 * it in the public guest projection. Guest identities require an explicit
 * host grant as well as a signed personal link. */
export type DiscussionReaction = '👍' | '❤️' | '🎉';
export type DiscussionPost = {
  id: string;
  authorKey: string;
  authorName: string;
  authorRole: 'host' | 'guest';
  body: string;
  createdAt: string;
  parentId?: string;
  visibility: 'group' | 'private';
  pinned?: boolean;
  hidden?: boolean;
  deleted?: boolean;
  reactions?: { actor: string; emoji: DiscussionReaction }[];
};
export type GuestDiscussion = {
  enabled: boolean;
  invitedGuestIds: string[];
  blockedGuestIds: string[];
  posts: DiscussionPost[];
  readAt: Record<string, string>;
  watching?: string[];
};
export const REACTIONS: DiscussionReaction[] = ['👍', '❤️', '🎉'];
export function emptyDiscussion(): GuestDiscussion {
  return { enabled: false, invitedGuestIds: [], blockedGuestIds: [], posts: [], readAt: {} };
}
export function discussionFor(value?: GuestDiscussion): GuestDiscussion {
  return value ?? emptyDiscussion();
}
export type DiscussionActor = { key: string; name: string; role: 'host' | 'guest'; guestId?: string };

/** A private thread belongs to the guest who started it and the host team. */
export function visibleDiscussionPosts(discussion: GuestDiscussion, actor: DiscussionActor) {
  const roots = discussion.posts.filter(p => !p.parentId);
  const visibleRoots = new Set(roots.filter(p =>
    actor.role === 'host' || (!p.hidden && (p.visibility === 'group' || p.authorKey === actor.key)),
  ).map(p => p.id));
  return discussion.posts.filter(p =>
    visibleRoots.has(p.parentId ?? p.id) &&
    (actor.role === 'host' || !p.hidden),
  );
}
