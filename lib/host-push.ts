import { getPool } from './db';

type Job = { notification_id: string; token: string; attempts: number; invitation_id: string; user_id: string };
const pushHeaders = () => ({
  'content-type': 'application/json', accept: 'application/json',
  ...(process.env.EXPO_PUSH_ACCESS_TOKEN ? { authorization: `Bearer ${process.env.EXPO_PUSH_ACCESS_TOKEN}` } : {}),
});

/** Expo receipts report provider errors after a ticket has been accepted. */
async function checkReceipts() {
  const pool = getPool();
  const { rows } = await pool.query<{ receipt_id: string; token: string }>(
    `select receipt_id, token from host_push_receipts
      where check_after <= now() order by check_after limit 100`,
  );
  if (!rows.length) return;
  try {
    const response = await fetch('https://exp.host/--/api/v2/push/getReceipts', {
      method: 'POST', headers: pushHeaders(), signal: AbortSignal.timeout(6000),
      body: JSON.stringify({ ids: rows.map(row => row.receipt_id) }),
    });
    if (!response.ok) return;
    const result = await response.json() as { data?: Record<string, { status: string; details?: { error?: string } }> };
    for (const row of rows) {
      const receipt = result.data?.[row.receipt_id];
      if (receipt?.details?.error === 'DeviceNotRegistered') {
        await pool.query('delete from host_push_devices where token = $1', [row.token]);
      } else if (receipt) {
        await pool.query('delete from host_push_receipts where receipt_id = $1', [row.receipt_id]);
      } else {
        await pool.query(`delete from host_push_receipts where receipt_id = $1 and created_at < now() - interval '24 hours'`, [row.receipt_id]);
        await pool.query(`update host_push_receipts set check_after = now() + interval '15 minutes' where receipt_id = $1`, [row.receipt_id]);
      }
    }
  } catch { /* A later scheduled run can check the receipts again. */ }
}

/** Lease a small batch. Failed deliveries remain available for a later run. */
export async function dispatchHostPush() {
  const pool = getPool();
  await checkReceipts().catch(() => undefined);
  // Remove jobs for revoked co-hosts or devices since reassigned to another user.
  await pool.query(`delete from host_push_queue q using host_notifications n, invitations i, host_push_devices d
    where q.notification_id = n.id and n.invitation_id = i.id and q.token = d.token
      and (d.user_id <> n.user_id or not (coalesce(i.owner_id = n.user_id, false) or i.co_host_grants @> jsonb_build_array(jsonb_build_object('accountId', n.user_id))))`);
  const { rows } = await pool.query<Job>(`
    with ready as (
      select notification_id, token from host_push_queue
       where available_at <= now() and attempts < 8
       order by available_at limit 50 for update skip locked
    )
    update host_push_queue q set attempts = q.attempts + 1, available_at = now() + interval '2 minutes'
      from ready r where q.notification_id = r.notification_id and q.token = r.token
    returning q.notification_id, q.token, q.attempts,
      (select invitation_id from host_notifications where id = q.notification_id) as invitation_id,
      (select user_id from host_notifications where id = q.notification_id) as user_id`);
  if (!rows.length) return { processed: 0 };

  const retry = async (job: Job) => {
    await pool.query(`update host_push_queue set available_at = now() + ($3 * interval '1 second')
      where notification_id = $1 and token = $2`,
    [job.notification_id, job.token, Math.min(3600, 30 * 2 ** job.attempts)]);
  };
  try {
    const response = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST', signal: AbortSignal.timeout(6000),
      headers: pushHeaders(),
      body: JSON.stringify(rows.map(job => ({
        to: job.token, title: 'Guest response', body: 'A guest responded to your invitation.',
        sound: 'default', channelId: 'guest-responses',
        data: { notificationId: job.notification_id, invitationId: job.invitation_id, userId: job.user_id },
      }))),
    });
    if (!response.ok) { await Promise.all(rows.map(retry)); return { processed: 0 }; }
    const result = await response.json() as { data?: { status: string; id?: string; details?: { error?: string } }[] };
    await Promise.all(rows.map(async (job, index) => {
      const ticket = result.data?.[index];
      if (ticket?.status === 'ok' && ticket.id) {
        await pool.query(`with receipt as (
          insert into host_push_receipts (receipt_id, token) values ($1, $2) on conflict do nothing
        ) delete from host_push_queue where notification_id = $3 and token = $2`,
        [ticket.id, job.token, job.notification_id]);
      }
      else if (ticket?.details?.error === 'DeviceNotRegistered') {
        await pool.query('delete from host_push_devices where token = $1', [job.token]);
      } else await retry(job);
    }));
  } catch {
    await Promise.all(rows.map(retry));
    return { processed: 0 };
  }
  return { processed: rows.length };
}
