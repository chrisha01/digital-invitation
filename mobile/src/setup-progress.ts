import type { Invitation } from './api';

export type CheckState = 'complete' | 'partial' | 'empty' | 'unknown' | 'optional';
export type GuideField = { label: string; filled: boolean; optional?: boolean };
export type GuideCheck = { state: CheckState; fields: GuideField[]; note?: string };
export type PageProgress = { allowed: boolean; published: boolean };

/** Completion describes saved data. Visiting a tutorial page never completes a task. */
export function setupChecks(invitation: Invitation | null, page: PageProgress | null, shared: boolean): GuideCheck[] {
  const title = Boolean(invitation?.title?.trim());
  const date = Boolean(invitation?.startsAt && Number.isFinite(Date.parse(invitation.startsAt)));
  const location = Boolean(invitation?.location?.trim());
  const host = Boolean(invitation?.host?.trim());
  const design = Boolean(invitation?.designSlug);
  const guests = (invitation?.guestCount ?? 0) > 0;
  const replied = (invitation?.repliedCount ?? 0) > 0;
  const details: GuideField[] = [
    { label: 'Event title', filled: title }, { label: 'Date and time', filled: date },
    { label: 'Location', filled: location, optional: true }, { label: 'Host name', filled: host, optional: true },
  ];
  return [
    { state: title && date ? 'complete' : title || date ? 'partial' : 'empty', fields: details,
      note: 'Add a title and date to complete this step. Location and host name are optional.' },
    { state: design ? 'complete' : 'empty', fields: [{ label: 'Card design selected', filled: design }] },
    { state: guests ? 'complete' : 'empty', fields: [{ label: 'At least one guest added', filled: guests }] },
    { state: shared || replied ? 'complete' : 'empty', fields: [
      { label: 'Invitation shared', filled: shared || replied }, { label: 'First RSVP received', filled: replied, optional: true },
    ], note: replied ? 'A reply confirms that a guest received the invitation.' : 'Sharing is marked manually when no replies have arrived.' },
    { state: page === null ? 'unknown' : page.published ? 'complete' : 'optional', fields: [{ label: 'Event Page published', filled: Boolean(page?.published), optional: true }],
      note: page === null ? 'Event Page status is unavailable.' : !page.allowed ? 'Available on Letter and Suite.' : 'Optional for your invitation.' },
  ];
}
