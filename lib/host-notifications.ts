import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { getPool } from './db';
import type { Invitation, RsvpStatus } from './types';

type ReplyStatus = Exclude<RsvpStatus, 'invited'>;

/** Called inside the RSVP transaction after all validation succeeds. */
export async function recordReplyNotification(
  client: PoolClient, invitation: Invitation, guestName: string, status: ReplyStatus,
) {
  if (!invitation.ownerId) return;
  const recipients = [...new Set([invitation.ownerId, ...(invitation.collaboratorAccountIds ?? [])])];
  // Only accounts that still exist receive notices. The invitation row is locked
  // by mutateInvitation, so accepted grants cannot change during this write.
  const inserted = await client.query<{ id: string; user_id: string }>(
    `insert into host_notifications (id, user_id, invitation_id, guest_name, status)
     select n.id, u.id, $3, $4, $5
       from unnest($1::text[], $2::text[]) as n(id, user_id)
       join users u on u.id = n.user_id
     returning id, user_id`,
    [recipients.map(() => `notice_${randomUUID()}`), recipients, invitation.id, guestName, status],
  );
  if (inserted.rows.length) {
    await client.query(
      `insert into host_push_queue (notification_id, token)
       select n.id, d.token from host_notifications n
       join host_push_devices d on d.user_id = n.user_id
       where n.id = any($1::text[]) on conflict do nothing`,
      [inserted.rows.map(row => row.id)],
    );
  }
}

type NoticeRow = {
  id: string; invitation_id: string; title: string; guest_name: string;
  status: ReplyStatus; created_at: Date; read_at: Date | null;
};

// A revoked co-host must immediately lose access to previous notices too.
const ACCESS = `(i.owner_id = $1 or i.co_host_grants @> $2::jsonb)`;
const accessArgs = (userId: string) => [userId, JSON.stringify([{ accountId: userId }])];

export async function hostNotifications(userId: string) {
  const pool = getPool();
  const args = accessArgs(userId);
  const [list, count] = await Promise.all([
    pool.query<NoticeRow>(
      `select n.id, n.invitation_id, i.title, n.guest_name, n.status, n.created_at, n.read_at
         from host_notifications n join invitations i on i.id = n.invitation_id
        where n.user_id = $1 and ${ACCESS}
        order by n.created_at desc, n.id desc limit 50`, args,
    ),
    pool.query<{ count: number }>(
      `select count(*)::int as count from host_notifications n
        join invitations i on i.id = n.invitation_id
       where n.user_id = $1 and n.read_at is null and ${ACCESS}`, args,
    ),
  ]);
  return {
    notifications: list.rows.map((n) => ({
      id: n.id, invitationId: n.invitation_id, invitationTitle: n.title || 'Untitled invitation',
      guestName: n.guest_name, status: n.status, createdAt: n.created_at.toISOString(),
      readAt: n.read_at?.toISOString() ?? null,
    })),
    unreadCount: count.rows[0]?.count ?? 0,
  };
}

export async function readHostNotifications(userId: string, id?: string) {
  const args = accessArgs(userId);
  await getPool().query(
    `update host_notifications n set read_at = coalesce(n.read_at, now())
       from invitations i
      where i.id = n.invitation_id and n.user_id = $1 and ${ACCESS}
        and ($3::text is null or n.id = $3)`,
    [...args, id ?? null],
  );
  const { rows } = await getPool().query<{ count: number }>(
    `select count(*)::int as count from host_notifications n
       join invitations i on i.id = n.invitation_id
      where n.user_id = $1 and n.read_at is null and ${ACCESS}`, args,
  );
  return { unreadCount: rows[0]?.count ?? 0 };
}
