import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import type { SessionUser } from './auth';
import type { CoHostGrant } from './co-host-grants';
import { getPool } from './db';
import { eventPagesAllowed, guestsOnPlan } from './plan-caps';
import type { Guest, Invitation } from './types';

type RequestStatus = 'pending' | 'approved' | 'declined';
type RequestRow = {
  id: string; name: string; email: string; status: RequestStatus;
  guest_id: string | null; created_at: Date | string;
};
type LockedInvitation = {
  document: Invitation; owner_id: string | null; co_host_grants: CoHostGrant[] | null; plan: string | null;
};

export class EventRequestError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

function canReview(row: LockedInvitation, user: SessionUser) {
  return row.owner_id === user.id || row.co_host_grants?.some(grant => grant.accountId === user.id) === true;
}

function acceptsRequests(row: LockedInvitation): boolean {
  const page = row.document.eventPage?.published;
  const starts = row.document.event?.startsAt ? new Date(row.document.event.startsAt).getTime() : NaN;
  return eventPagesAllowed(row.plan) && page?.visibility === 'public' && page.allowRequests === true &&
    (!Number.isFinite(starts) || starts > Date.now());
}

/** Lock the same invitation row used by guest and editor writes. */
async function withInvitation<T>(id: string, action: (client: PoolClient, row: LockedInvitation) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('begin');
    const { rows } = await client.query<LockedInvitation>(
      `select i.document, i.owner_id, i.co_host_grants, u.plan
         from invitations i join users u on u.id = i.owner_id
        where i.id = $1 for update of i`, [id],
    );
    if (!rows[0]) throw new EventRequestError(404, 'Event Page unavailable.');
    const result = await action(client, rows[0]);
    await client.query('commit');
    return result;
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw error;
  } finally { client.release(); }
}

export async function submitEventRequest(id: string, name: string, email: string): Promise<void> {
  await withInvitation(id, async (client, row) => {
    if (!acceptsRequests(row)) throw new EventRequestError(404, 'Event Page unavailable.');
    // Bound outstanding requests per event even if callers rotate addresses.
    const { rows: [count] } = await client.query<{ count: number }>(
      "select count(*)::int as count from event_page_requests where invitation_id = $1 and status = 'pending'", [id],
    );
    if (count.count >= 500) throw new EventRequestError(429, 'This event is not accepting more requests right now.');
    await client.query(
      `insert into event_page_requests (id, invitation_id, name, email)
       values ($1, $2, $3, $4) on conflict (invitation_id, email) do nothing`,
      [`req_${randomUUID()}`, id, name, email.toLowerCase()],
    );
  });
}

export type EventRequestItem = {
  id: string; name: string; email: string; status: RequestStatus; createdAt: string;
};
function item(row: RequestRow): EventRequestItem {
  return { id: row.id, name: row.name, email: row.email, status: row.status,
    createdAt: new Date(row.created_at).toISOString() };
}

export async function listEventRequests(id: string, user: SessionUser): Promise<EventRequestItem[]> {
  return withInvitation(id, async (client, row) => {
    if (!canReview(row, user) || !eventPagesAllowed(row.plan)) throw new EventRequestError(404, 'Event Page unavailable.');
    const { rows } = await client.query<RequestRow>(
      `select id, name, email, status, guest_id, created_at from event_page_requests
        where invitation_id = $1
        order by (status = 'pending') desc, created_at desc limit 550`, [id],
    );
    return rows.map(item);
  });
}

export async function reviewEventRequest(
  id: string, requestId: string, action: 'approve' | 'decline', user: SessionUser,
): Promise<EventRequestItem> {
  return withInvitation(id, async (client, row) => {
    if (!canReview(row, user) || !eventPagesAllowed(row.plan)) throw new EventRequestError(404, 'Event Page unavailable.');
    const { rows } = await client.query<RequestRow>(
      `select id, name, email, status, guest_id, created_at from event_page_requests
        where invitation_id = $1 and id = $2 for update`, [id, requestId],
    );
    const request = rows[0];
    if (!request) throw new EventRequestError(404, 'Request not found.');
    const status = action === 'approve' ? 'approved' : 'declined';
    if (request.status === status) return item(request);
    if (request.status !== 'pending') throw new EventRequestError(409, 'This request has already been reviewed.');

    let guestId: string | null = null;
    if (action === 'approve') {
      if (!acceptsRequests(row)) throw new EventRequestError(409, 'Public requests are no longer open.');
      const guests = row.document.guests ?? [];
      const matches = guests.filter(guest => guest.email?.trim().toLowerCase() === request.email);
      if (matches.length) {
        if (matches.length !== 1 || matches[0].companionOf ||
            matches[0].name.trim().toLowerCase() !== request.name.toLowerCase()) {
          throw new EventRequestError(409, 'An existing guest uses this email. Review the guest list first.');
        }
        guestId = matches[0].id;
      } else {
        if (guests.length >= guestsOnPlan(row.plan)) throw new EventRequestError(409, 'The guest list is full.');
        guestId = `guest_${randomUUID()}`;
        const guest: Guest = {
          id: guestId, name: request.name, email: request.email, tag: '', status: 'invited',
          plusOnes: 0, adults: 0, children: 0, answers: {}, message: '', respondedAt: null,
        };
        const updatedAt = new Date().toISOString();
        // Keep all other document fields and their mirrored columns intact.
        await client.query(
          `update invitations
              set document = jsonb_set(jsonb_set(document, '{guests}', $2::jsonb), '{updatedAt}', to_jsonb($3::text)),
                  updated_at = $3::timestamptz
            where id = $1`, [id, JSON.stringify([...guests, guest]), updatedAt],
        );
      }
    }
    await client.query(
      'update event_page_requests set status = $3, guest_id = $4, reviewed_at = now() where invitation_id = $1 and id = $2',
      [id, requestId, status, guestId],
    );
    return item({ ...request, status, guest_id: guestId });
  });
}
