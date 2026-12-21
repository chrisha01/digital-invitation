import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import type { CoHostGrant } from './co-host-grants';
import { getPool } from './db';
import { planKey, type PlanKey } from './plan-caps';
import type { SmsResult } from './sms';
import type { Invitation, InvitationSummary } from './types';

/**
 * Invitations live in Postgres as whole documents, with the fields the app
 * queries lifted into columns. Every export here keeps the signature it had when
 * the store was a JSON file, so callers did not change.
 */

type DocumentRow = { document: Invitation; co_host_grants: CoHostGrant[] | null };
const DOCUMENT_COLUMNS = 'document, co_host_grants';

/** ACL data is always derived from the grant column, not editable/imported JSON. */
function withCoHosts({ document, co_host_grants }: DocumentRow): Invitation {
  const grants = co_host_grants ?? [];
  return {
    ...document,
    // Invitation cards are personal-link only. Apply this to legacy documents
    // as well, so an old public setting cannot expose the card on read.
    settings: { ...document.settings, visibility: 'private' },
    collaborators: grants.map(({ email }) => email),
    pendingCollaborators: grants.filter(({ accountId }) => !accountId).map(({ email }) => email),
    collaboratorAccountIds: grants.flatMap(({ accountId }) => accountId ? [accountId] : []),
  };
}

/**
 * Counts a list page needs, taken out of the document by Postgres.
 *
 * A document holds every guest and, when no bucket is configured, a base64
 * photo; reading whole documents just to show six numbers shipped hundreds of
 * kilobytes per invitation over the network on every visit to the home page or a
 * dashboard. This projection keeps the document on the server.
 */
const SUMMARY_COLUMNS = `
  id,
  coalesce(nullif(document->>'title', ''), nullif(document->'event'->>'title', ''), 'Untitled invitation') as title,
  document->>'designSlug' as design_slug,
  document->>'updatedAt' as updated_at,
  document->'event'->>'startsAt' as starts_at,
  document->'event'->>'location' as location,
  jsonb_array_length(coalesce(document->'guests', '[]'::jsonb)) as guest_count,
  coalesce(stats.replied_count, 0) as replied_count,
  coalesce(stats.yes_count, 0) as yes_count,
  coalesce(stats.maybe_count, 0) as maybe_count,
  coalesce(stats.checked_in, 0) as checked_in,
  coalesce(stats.headcount, 0) as headcount,
  coalesce(
    (select layer->>'text'
       from jsonb_array_elements(coalesce(document->'card'->'layers', '[]'::jsonb)) as layer
      where layer->>'name' = 'Hosts'
      limit 1),
    document->'event'->>'host'
  ) as preview`;

// The headcount rule from lib/checkin.ts: a yes counts as the people named, or
// the guest plus their plus-ones, whichever is more.
const SUMMARY_GUESTS = `
  left join lateral (
    select
      count(*) filter (where g->>'status' in ('yes', 'no', 'maybe')) as replied_count,
      count(*) filter (where g->>'status' = 'yes') as yes_count,
      count(*) filter (where g->>'status' = 'maybe') as maybe_count,
      count(*) filter (where nullif(g->>'checkedInAt', '') is not null) as checked_in,
      coalesce(sum(
        case when g->>'status' = 'yes' then
          greatest(
            1,
            coalesce((g->>'adults')::int, 0) + coalesce((g->>'children')::int, 0),
            1 + coalesce((g->>'plusOnes')::int, 0)
          )
        else 0 end
      ), 0) as headcount
    from jsonb_array_elements(coalesce(document->'guests', '[]'::jsonb)) as g
  ) as stats on true`;

type SummaryRow = {
  id: string;
  owner_name?: string | null;
  title: string;
  design_slug: string;
  updated_at: string;
  starts_at: string | null;
  location: string | null;
  guest_count: number;
  replied_count: string;
  yes_count: string;
  maybe_count: string;
  checked_in: string;
  headcount: string;
  preview: string | null;
};

function toSummary(row: SummaryRow): InvitationSummary {
  return {
    id: row.id,
    ...(row.owner_name ? { ownerName: row.owner_name } : {}),
    title: row.title,
    designSlug: row.design_slug,
    updatedAt: row.updated_at,
    startsAt: row.starts_at ?? '',
    location: row.location ?? '',
    guestCount: Number(row.guest_count),
    repliedCount: Number(row.replied_count),
    yesCount: Number(row.yes_count),
    maybeCount: Number(row.maybe_count),
    checkedIn: Number(row.checked_in),
    headcount: Number(row.headcount),
    preview: row.preview ?? '',
  };
}

/** The column values that mirror a stored document. */
function columns(inv: Invitation) {
  const starts = inv.event?.startsAt ? new Date(inv.event.startsAt) : null;
  const now = new Date().toISOString();
  const rawVisibility = inv.settings?.visibility;
  const visibility = rawVisibility === 'private' || rawVisibility === 'public' ? rawVisibility : 'link-only';
  const location = inv.discoverability;
  const latitude = location?.latitude;
  const longitude = location?.longitude;
  const validCoordinates = typeof latitude === 'number' && Number.isFinite(latitude) && latitude >= -90 && latitude <= 90 &&
    typeof longitude === 'number' && Number.isFinite(longitude) && longitude >= -180 && longitude <= 180;
  return {
    id: inv.id,
    ownerId: inv.ownerId ?? null,
    title: inv.title ?? '',
    designSlug: inv.designSlug ?? '',
    startsAt: starts && !Number.isNaN(starts.getTime()) ? starts.toISOString() : null,
    createdAt: inv.createdAt || now,
    updatedAt: inv.updatedAt || now,
    visibility,
    discoverableArea: typeof location?.area === 'string' ? location.area.trim().slice(0, 100) || null : null,
    discoveryLatitude: validCoordinates ? Math.round(latitude! * 100) / 100 : null,
    discoveryLongitude: validCoordinates ? Math.round(longitude! * 100) / 100 : null,
    document: Object.fromEntries(Object.entries(inv).filter(([key]) =>
      !['collaborators', 'pendingCollaborators', 'collaboratorAccountIds'].includes(key))),
  };
}

const UPSERT = `
  insert into invitations
    (id, owner_id, title, design_slug, starts_at, created_at, updated_at, event_visibility,
     discovery_area, discovery_latitude, discovery_longitude, document)
  values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
  on conflict (id) do update set
    owner_id = excluded.owner_id,
    title = excluded.title,
    design_slug = excluded.design_slug,
    starts_at = excluded.starts_at,
    created_at = excluded.created_at,
    updated_at = excluded.updated_at,
    event_visibility = excluded.event_visibility,
    discovery_area = excluded.discovery_area,
    discovery_latitude = excluded.discovery_latitude,
    discovery_longitude = excluded.discovery_longitude,
    document = excluded.document
`;

function upsertValues(inv: Invitation) {
  const c = columns(inv);
  return [
    c.id,
    c.ownerId,
    c.title,
    c.designSlug,
    c.startsAt,
    c.createdAt,
    c.updatedAt,
    c.visibility,
    c.discoverableArea,
    c.discoveryLatitude,
    c.discoveryLongitude,
    c.document,
  ];
}

export type NearbyPublicEvent = {
  id: string;
  title: string;
  host: string;
  startsAt: string;
  area: string;
  background: string;
  distanceKm?: number;
};

export type PublicEventPage = {
  events: NearbyPublicEvent[];
  hasMore: boolean;
};

/** Browse published, explicitly public Letter and Suite Event Pages without exposing invitation documents. */
export async function listPublicEvents(city?: string, offset = 0, viewerKey?: string): Promise<PublicEventPage> {
  const pageSize = 60;
  const query = `
    select id,
           coalesce(nullif(document #>> '{eventPage,published,title}', ''), 'Gathering') as event_title,
           coalesce(document #>> '{eventPage,published,publicHost}', '') as host,
           starts_at,
           case when coalesce(document #> '{eventPage,published,hiddenSections}', '[]'::jsonb) ? 'location'
                  or document #>> '{eventPage,published,sectionAudience,location}' = 'invited'
                then '' else coalesce(document #>> '{eventPage,published,publicArea}', '') end as area,
           coalesce(document #>> '{eventPage,published,background}', 'default') as background
      from invitations
     where document #>> '{eventPage,published,visibility}' = 'public'
       and not exists (select 1 from moderation_reports mr where mr.target_type = 'event'
         and mr.invitation_id = invitations.id and mr.target_id = invitations.id and mr.status = 'actioned')
       and not exists (select 1 from moderation_blocks mb where mb.blocker_key = $3
         and mb.subject_key = 'user:' || invitations.owner_id)
       and exists (select 1 from users u where u.id = invitations.owner_id and u.plan in ('letter', 'suite'))
         and (starts_at is null or starts_at > now())
       and ($1::text is null or (
         not (coalesce(document #> '{eventPage,published,hiddenSections}', '[]'::jsonb) ? 'location')
         and coalesce(document #>> '{eventPage,published,sectionAudience,location}', 'all') <> 'invited'
         and strpos(lower(coalesce(document #>> '{eventPage,published,publicArea}', '')), lower($1)) > 0))
       and not exists (
         select 1 from invitation_draft_claims expired_draft
          where expired_draft.invitation_id = invitations.id
            and expired_draft.expires_at <= now()
            and invitations.owner_id is null
       )
       order by starts_at asc nulls last, id asc
     limit ${pageSize + 1} offset $2`;
  const { rows } = await getPool().query<{
    id: string;
    event_title: string;
    host: string;
    starts_at: Date | string | null;
    area: string;
    background: string;
  }>(query, [city?.trim() || null, offset, viewerKey ?? null]);
  const hasMore = rows.length > pageSize;
  const events = rows.slice(0, pageSize).map((row) => ({
    id: row.id,
    title: row.event_title,
    host: row.host,
    startsAt: row.starts_at ? new Date(row.starts_at).toISOString() : '',
    area: row.area,
    background: row.background,
  }));
  return { events, hasMore };
}

/** Search only explicitly public future events and never select their documents. */
export async function listNearbyPublicEvents(
  latitude: number,
  longitude: number,
  radiusKm: number,
  viewerKey?: string,
): Promise<NearbyPublicEvent[]> {
  const latDelta = radiusKm / 110.574;
  const lonDelta = Math.min(180, radiusKm / (111.32 * Math.max(0.01, Math.cos(latitude * Math.PI / 180))));
  const latMin = Math.max(-90, latitude - latDelta);
  const latMax = Math.min(90, latitude + latDelta);
  const lonMin = longitude - lonDelta;
  const lonMax = longitude + lonDelta;
  const query = `
    with candidates as (
    select id,
           coalesce(nullif(document #>> '{eventPage,published,title}', ''), 'Gathering') as event_title,
           coalesce(document #>> '{eventPage,published,publicHost}', '') as host,
           starts_at,
           coalesce(document #>> '{eventPage,published,publicArea}', '') as area,
           coalesce(document #>> '{eventPage,published,background}', 'default') as background,
           6371 * 2 * asin(sqrt(least(1,
             power(sin(radians(point.latitude - $1) / 2), 2) +
             cos(radians($1)) * cos(radians(point.latitude)) *
             power(sin(radians(point.longitude - $2) / 2), 2)
           ))) as distance_km
      from invitations
      cross join lateral (
        select (document #>> '{eventPage,published,publicLocation,latitude}')::double precision as latitude,
               (document #>> '{eventPage,published,publicLocation,longitude}')::double precision as longitude
      ) point
     where document #>> '{eventPage,published,visibility}' = 'public'
       and not exists (select 1 from moderation_reports mr where mr.target_type = 'event'
         and mr.invitation_id = invitations.id and mr.target_id = invitations.id and mr.status = 'actioned')
       and not exists (select 1 from moderation_blocks mb where mb.blocker_key = $8
         and mb.subject_key = 'user:' || invitations.owner_id)
       and not (coalesce(document #> '{eventPage,published,hiddenSections}', '[]'::jsonb) ? 'location')
       and coalesce(document #>> '{eventPage,published,sectionAudience,location}', 'all') <> 'invited'
       and exists (select 1 from users u where u.id = invitations.owner_id and u.plan in ('letter', 'suite'))
         and (starts_at is null or starts_at > now())
       and not exists (
         select 1 from invitation_draft_claims expired_draft
          where expired_draft.invitation_id = invitations.id
            and expired_draft.expires_at <= now()
            and invitations.owner_id is null
       )
       and point.latitude is not null
       and point.longitude is not null
       and point.latitude between $3 and $4
       and (($5 < -180 or $6 > 180) or point.longitude between $5 and $6)
    )
    select id, event_title, host, starts_at, area, background, distance_km
      from candidates
     where distance_km <= $7
     order by distance_km asc, starts_at asc
     limit 30`;
  const { rows } = await getPool().query<{
    id: string;
    event_title: string;
    host: string;
    starts_at: Date | string | null;
    area: string;
    background: string;
    distance_km: number | string;
  }>(query, [latitude, longitude, latMin, latMax, lonMin, lonMax, radiusKm, viewerKey ?? null]);
  return rows.map((row) => ({
    id: row.id,
    title: row.event_title,
    host: row.host,
    startsAt: row.starts_at ? new Date(row.starts_at).toISOString() : '',
    area: row.area,
    background: row.background,
    distanceKm: Number(row.distance_km),
  }));
}

/** Read just enough to choose the homepage's primary action. */
export async function hasManageableInvitation(accountId: string): Promise<boolean> {
  const { rows: [row] } = await getPool().query<{ found: boolean }>(`
    select exists (select 1 from invitations where owner_id = $1)
        or exists (select 1 from invitations where owner_id is not null and co_host_grants @> $2::jsonb) as found`,
    [accountId, JSON.stringify([{ accountId }])]);
  return row.found;
}

export async function listInvitations(ownerId?: string): Promise<InvitationSummary[]> {
  const pool = getPool();
  const sql = `select ${SUMMARY_COLUMNS} from invitations ${SUMMARY_GUESTS}`;
  const { rows } = ownerId
    ? await pool.query<SummaryRow>(`${sql} where owner_id = $1 order by updated_at desc`, [ownerId])
    : await pool.query<SummaryRow>(`${sql} order by updated_at desc`);
  return rows.map(toSummary);
}

export async function getInvitation(id: string): Promise<Invitation | null> {
  const { rows } = await getPool().query<DocumentRow>(
    `select ${DOCUMENT_COLUMNS} from invitations where id = $1`,
    [id],
  );
  return rows[0] ? withCoHosts(rows[0]) : null;
}

export async function putInvitation(invitation: Invitation): Promise<Invitation> {
  await getPool().query(UPSERT, upsertValues(invitation));
  return invitation;
}

/** Store an anonymous invitation and its credential verifier atomically. */
export async function createInvitationDraft(
  invitation: Invitation,
  secretHash: string,
  expiresAt: Date,
): Promise<string[]> {
  const client = await getPool().connect();
  try {
    await client.query('begin');
    // Expired ownerless drafts no longer have a valid recovery credential or
    // host. Remove them before adding another anonymous document.
    const expired = await client.query<{ document: Invitation }>(`
      with removed as (
        delete from invitations i
         using invitation_draft_claims c
         where c.invitation_id = i.id
           and i.owner_id is null
           and c.expires_at <= now()
         returning i.document
      )
      select document from removed`);
    await client.query(UPSERT, upsertValues({ ...invitation, ownerId: undefined }));
    await client.query(
      `insert into invitation_draft_claims (invitation_id, secret_hash, expires_at)
       values ($1, $2, $3)`,
      [invitation.id, secretHash, expiresAt.toISOString()],
    );
    await client.query('commit');
    return expired.rows.flatMap(({ document }) => [
      document.card?.photo,
      document.card?.portrait,
      document.backdrop?.image,
      document.event?.guestInfo?.registryImage,
      document.eventPage?.draft?.customBackground?.image,
      document.eventPage?.published?.customBackground?.image,
      ...(document.eventPage?.retainedImages?.map(item => item.url) ?? []),
      ...(document.eventPage?.draft?.registry?.links.flatMap(link => link.image ? [link.image] : []) ?? []),
      ...(document.eventPage?.published?.registry?.links.flatMap(link => link.image ? [link.image] : []) ?? []),
      ...(document.eventPage?.draft?.gallery?.map(item => item.image) ?? []),
      ...(document.eventPage?.published?.gallery?.map(item => item.image) ?? []),
    ].filter((url): url is string => typeof url === 'string' && url.length > 0));
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

/** Verify a browser's bearer proof for one particular anonymous draft. */
export async function verifyInvitationDraft(invitationId: string, secretHash: string): Promise<boolean> {
  const { rows } = await getPool().query<{ valid: boolean }>(
    `select exists (
       select 1
         from invitation_draft_claims c
         join invitations i on i.id = c.invitation_id
        where c.invitation_id = $1 and c.secret_hash = $2
          and c.expires_at > now() and i.owner_id is null
     ) as valid`,
    [invitationId, secretHash],
  );
  return rows[0]?.valid === true;
}

/** Whether an unclaimed draft has passed its recovery/public lifetime. */
export async function isExpiredInvitationDraft(invitationId: string): Promise<boolean> {
  const { rows } = await getPool().query<{ expired: boolean }>(
    `select exists (
       select 1
         from invitation_draft_claims c
         join invitations i on i.id = c.invitation_id
        where c.invitation_id = $1
          and c.expires_at <= now()
          and i.owner_id is null
     ) as expired`,
    [invitationId],
  );
  return rows[0]?.expired === true;
}

/**
 * Claim exactly one draft under the account row lock used by plan-cap checks.
 * When the cap is full, no ownership or credential row is changed so the user
 * can return after freeing space or changing plans.
 */
export async function claimInvitationDraft(
  invitationId: string,
  secretHash: string,
  ownerId: string,
  cap: number,
): Promise<'claimed' | 'limit' | 'invalid'> {
  const client = await getPool().connect();
  try {
    await client.query('begin');
    const { rows: [account] } = await client.query<{ id: string }>(
      'select id from users where id = $1 for update', [ownerId],
    );
    const { rows: [draft] } = await client.query<{ owner_id: string | null; secret_hash: string; expires_at: Date | string }>(
      `select i.owner_id, c.secret_hash, c.expires_at
         from invitations i
         join invitation_draft_claims c on c.invitation_id = i.id
        where i.id = $1 for update of i, c`,
      [invitationId],
    );
    if (!draft || draft.owner_id !== null || draft.secret_hash !== secretHash ||
        new Date(draft.expires_at).getTime() <= Date.now()) {
      await client.query('rollback');
      return 'invalid';
    }
    if (!account) {
      await client.query('rollback');
      return 'invalid';
    }

    const { rows: [count] } = await client.query<{ total: number }>(
      'select count(*)::int as total from invitations where owner_id = $1',
      [ownerId],
    );
    if (count.total >= cap) {
      await client.query('rollback');
      return 'limit';
    }

    await client.query(
      `update invitations
          set owner_id = $2,
              document = jsonb_set(document, '{ownerId}', to_jsonb($2::text), true)
        where id = $1 and owner_id is null`,
      [invitationId, ownerId],
    );
    await client.query('delete from invitation_draft_claims where invitation_id = $1', [invitationId]);
    await client.query('commit');
    return 'claimed';
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Creates an invitation only while the account is under its plan's cap.
 *
 * Locking the owner's row first serialises two "Start blank" taps that arrive
 * together: without it both read `cap - 1` and both insert. An invitation with
 * no owner (an import from before accounts existed) carries no cap and is
 * written as before.
 */
export async function putInvitationWithinCap(
  invitation: Invitation,
  cap: number,
): Promise<boolean> {
  const ownerId = invitation.ownerId;
  if (!ownerId) {
    await putInvitation(invitation);
    return true;
  }

  const client = await getPool().connect();
  try {
    await client.query('begin');
    const account = await client.query('select 1 from users where id = $1 for update', [ownerId]);
    if (!account.rowCount) {
      await client.query('rollback');
      return false;
    }
    const { rows } = await client.query<{ total: number }>(
      'select count(*)::int as total from invitations where owner_id = $1',
      [ownerId],
    );
    if (rows[0].total >= cap) {
      await client.query('rollback');
      return false;
    }

    await client.query(UPSERT, upsertValues(invitation));
    await client.query('commit');
    return true;
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function deleteInvitation(id: string): Promise<void> {
  await getPool().query('delete from invitations where id = $1', [id]);
}

/**
 * Reads the document, applies the change and writes it back inside one
 * transaction with the row locked, so two requests cannot lose each other's
 * edits the way the in-process queue had to prevent.
 */
export async function mutateInvitation(
  id: string,
  mutate: (invitation: Invitation, client: PoolClient) => unknown,
): Promise<Invitation | null> {
  const client = await getPool().connect();
  try {
    await client.query('begin');
    const { rows } = await client.query<DocumentRow>(
      `select ${DOCUMENT_COLUMNS} from invitations where id = $1 for update`,
      [id],
    );
    const existing = rows[0] ? withCoHosts(rows[0]) : null;
    if (!existing) {
      await client.query('rollback');
      return null;
    }

      await mutate(existing, client);
    existing.updatedAt = new Date().toISOString();

    const values = upsertValues(existing);
    await client.query(UPSERT, values);
    await client.query('commit');
    // Only after the commit: a change that rolled back never happened.
    return withCoHosts({ ...rows[0], document: existing });
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

/**
 * The plan an invitation's owner is on.
 *
 * A public reply carries no session, so the plan gate there has to read the
 * owner from the row. An invitation with no owner (one from before accounts
 * existed) and any unreadable plan fall back to the smallest one, so a missing
 * row can only ever make the ceiling lower, never unlimited.
 */
export async function ownerPlan(ownerId: string | null | undefined): Promise<PlanKey> {
  if (!ownerId) return planKey(null);
  const { rows } = await getPool().query<{ plan: string | null }>(
    'select plan from users where id = $1',
    [ownerId],
  );
  return planKey(rows[0]?.plan);
}

// Both reservation and usage read the database's UTC calendar. A dispatch is
// charged against the month it reserved, even if it finishes across midnight.
const SMS_MONTH = "date_trunc('month', now() at time zone 'UTC')::date";

type TextUsage = { used: number; cutoverHold: boolean };

async function readTextUsage(client: Pool | PoolClient, ownerId: string): Promise<TextUsage> {
  const { rows: [row] } = await client.query<{ used: number; cutover_hold: boolean }>(
    `select (select count(*)::int from sms_dispatch_slots
              where owner_id = $1 and month_start = ${SMS_MONTH} and outcome <> 'rejected') as used,
            exists (select 1 from sms_cutover_holds
                     where owner_id = $1 and month_start = ${SMS_MONTH}) as cutover_hold`,
    [ownerId],
  );
  return { used: row.used, cutoverHold: row.cutover_hold };
}

export async function textUsageThisMonth(ownerId: string): Promise<TextUsage> {
  return readTextUsage(getPool(), ownerId);
}

export type TextReservation =
  | { ok: true; id: string; limit: number; used: number; remaining: number }
  | { ok: false; id: null; limit: number; used: number; remaining: number; reason: 'allowance' | 'cutover' };

/** Serialize quota checks across all dispatches for this account, including reminders. */
export async function reserveTexts(
  ownerId: string,
  texts: number,
  limit: number,
): Promise<TextReservation> {
  const client = await getPool().connect();
  try {
    await client.query('begin');
    const owner = await client.query('select 1 from users where id = $1 for update', [ownerId]);
    const { used, cutoverHold } = await readTextUsage(client, ownerId);
    const remaining = cutoverHold || !owner.rowCount ? 0 : Math.max(0, limit - used);
    if (!Number.isInteger(texts) || texts < 1 || texts > remaining) {
      await client.query('rollback');
      return { ok: false, id: null, limit, used, remaining, reason: cutoverHold ? 'cutover' : 'allowance' };
    }

    const id = `textres_${randomUUID()}`;
    await client.query(
      `insert into sms_dispatch_slots (reservation_id, slot, owner_id, month_start)
       select $1, slot, $2, ${SMS_MONTH} from generate_series(1, $3::int) as slot`,
      [id, ownerId, texts],
    );
    await client.query('commit');
    return { ok: true, id, limit, used, remaining: remaining - texts };
  } catch (error) {
    await client.query('rollback').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

/** A single durable write replaces the hold with the provider outcome. */
export async function settleTextSlot(id: string, slot: number, result: SmsResult): Promise<void> {
  const { rowCount } = await getPool().query(
    `update sms_dispatch_slots
        set outcome = $3, provider = $4, provider_id = $5, settled_at = now()
      where reservation_id = $1 and slot = $2 and outcome = 'held'`,
    [id, slot, result.outcome, result.provider, result.outcome === 'accepted' ? result.providerId : null],
  );
  if (rowCount !== 1) throw new Error('SMS reservation could not be settled.');
}

/**
 * One inline picture, read without the rest of the document.
 *
 * Checking in, replying and every guest list write all make the document bigger,
 * and a document can carry a base64 photo; serving a picture used to pull the
 * whole row across the wire to read a single field. `#>` picks the slot out of
 * the stored jsonb, so only the bytes being served leave Postgres.
 */
export async function getInvitationImage(
  id: string,
  slot: 'photo' | 'portrait' | 'backdrop' | 'registry' | `gift-${string}`,
): Promise<string | null> {
  if (slot.startsWith('gift-')) {
    const giftId = slot.slice(5);
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(giftId)) return null;
    const { rows } = await getPool().query<{ value: string | null }>(
      `select gift->>'image' as value from invitations
       cross join lateral jsonb_array_elements(
         case when jsonb_typeof(document #> '{event,guestInfo,gifts}') = 'array'
           then document #> '{event,guestInfo,gifts}' else '[]'::jsonb end) gift
       where id = $1 and gift->>'id' = $2 limit 1`, [id, giftId],
    );
    return typeof rows[0]?.value === 'string' ? rows[0].value : null;
  }
  const path = slot === 'photo' ? ['card', 'photo']
    : slot === 'portrait' ? ['card', 'portrait']
      : slot === 'registry' ? ['event', 'guestInfo', 'registryImage']
        : ['backdrop', 'image'];
  const { rows } = await getPool().query<{ value: string | null }>(
    'select document #> $2::text[] as value from invitations where id = $1',
    [id, path],
  );
  const value = rows[0]?.value;
  return typeof value === 'string' && value.length > 0 ? value : null;
}

/** Every image URL any invitation references, for the orphan sweep. */
export async function listImageUrls(): Promise<string[]> {
  const { rows } = await getPool().query<{ url: string | null }>(
    `select distinct url from (
       select document->'card'->>'photo' as url from invitations
       union all select document->'card'->>'portrait' from invitations
       union all select document->'backdrop'->>'image' from invitations
       union all select document #>> '{event,guestInfo,registryImage}' from invitations
       union all select gift->>'image' from invitations cross join lateral jsonb_array_elements(
         case when jsonb_typeof(document #> '{event,guestInfo,gifts}') = 'array'
           then document #> '{event,guestInfo,gifts}' else '[]'::jsonb end) gift
       union all select document #>> '{eventPage,draft,customBackground,image}' from invitations
       union all select document #>> '{eventPage,published,customBackground,image}' from invitations
       union all select item->>'image' from invitations cross join lateral jsonb_array_elements(
         case when jsonb_typeof(document #> '{eventPage,draft,registry,links}') = 'array'
           then document #> '{eventPage,draft,registry,links}' else '[]'::jsonb end) item
       union all select item->>'image' from invitations cross join lateral jsonb_array_elements(
         case when jsonb_typeof(document #> '{eventPage,published,registry,links}') = 'array'
           then document #> '{eventPage,published,registry,links}' else '[]'::jsonb end) item
       union all select item->>'image' from invitations cross join lateral jsonb_array_elements(
         case when jsonb_typeof(document #> '{eventPage,draft,gallery}') = 'array'
           then document #> '{eventPage,draft,gallery}' else '[]'::jsonb end) item
       union all select item->>'image' from invitations cross join lateral jsonb_array_elements(
         case when jsonb_typeof(document #> '{eventPage,published,gallery}') = 'array'
           then document #> '{eventPage,published,gallery}' else '[]'::jsonb end) item
       union all select item->>'url' from invitations cross join lateral jsonb_array_elements(
         case when jsonb_typeof(document #> '{eventPage,retainedImages}') = 'array'
           then document #> '{eventPage,retainedImages}' else '[]'::jsonb end) item
         where item->>'expiresAt' > to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
     ) urls
     where url is not null`,
  );
  return rows.map((row) => row.url).filter((url): url is string => Boolean(url));
}

/** Whether any invitation still points at this uploaded image. */
export async function isImageReferenced(url: string): Promise<boolean> {
  const { rows } = await getPool().query(
    `select 1 from invitations
      where document->'card'->>'photo' = $1
         or document->'card'->>'portrait' = $1
         or document->'backdrop'->>'image' = $1
         or document #>> '{event,guestInfo,registryImage}' = $1
         or document #> '{event,guestInfo,gifts}' @> jsonb_build_array(jsonb_build_object('image', $1::text))
         or document #>> '{eventPage,draft,customBackground,image}' = $1
         or document #>> '{eventPage,published,customBackground,image}' = $1
         or document #> '{eventPage,draft,registry,links}' @> jsonb_build_array(jsonb_build_object('image', $1::text))
         or document #> '{eventPage,published,registry,links}' @> jsonb_build_array(jsonb_build_object('image', $1::text))
         or document #> '{eventPage,draft,gallery}' @> jsonb_build_array(jsonb_build_object('image', $1::text))
         or document #> '{eventPage,published,gallery}' @> jsonb_build_array(jsonb_build_object('image', $1::text))
         or exists (
           select 1 from jsonb_array_elements(
             case when jsonb_typeof(document #> '{eventPage,retainedImages}') = 'array'
               then document #> '{eventPage,retainedImages}' else '[]'::jsonb end) item
           where item->>'url' = $1
             and item->>'expiresAt' > to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
         )
      limit 1`,
    [url],
  );
  return rows.length > 0;
}

/** Invitations with an accepted co-host grant for this account. */
export async function listSharedInvitations(accountId: string): Promise<InvitationSummary[]> {
  const { rows } = await getPool().query<SummaryRow>(
    `select ${SUMMARY_COLUMNS},
        (select nullif(trim(u.name), '') from users u where u.id = invitations.owner_id) as owner_name
       from invitations ${SUMMARY_GUESTS}
      where owner_id is not null
        and co_host_grants @> $1::jsonb
      order by updated_at desc`,
    [JSON.stringify([{ accountId }])],
  );
  return rows.map(toSummary);
}
