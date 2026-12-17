import { parseEventPage, type EventPageConfig, type EventPageSection } from './event-page';

export type EventPageIssue = {
  section: 'overview' | 'background' | 'visibility' | EventPageSection;
  message: string;
  field?: string;
};

function validLink(value: string) {
  try {
    const url = new URL(value.trim());
    return ['http:', 'https:'].includes(url.protocol) && Boolean(url.hostname) && !url.username && !url.password;
  } catch { return false; }
}

/** Locate common incomplete fields before the shared snapshot validator runs. */
export function getEventPageIssue(draft: EventPageConfig): EventPageIssue | null {
  if (!draft.title.trim()) return { section: 'overview', field: 'title', message: 'Add a page title before saving.' };
  const scheduleIndex = draft.schedule.findIndex(item => !item.title.trim());
  if (scheduleIndex >= 0) {
    return { section: 'schedule', field: `schedule-${scheduleIndex}-title`, message: 'Add a title to each schedule item or remove the empty item.' };
  }
  for (const [index, session] of (draft.sessions ?? []).entries()) {
    if (!session.title.trim()) return { section: 'sessions', field: `session-${index}-title`, message: 'Add a title to each session or remove the empty session.' };
    if (!session.startsAt || !Number.isFinite(Date.parse(session.startsAt))) {
      return { section: 'sessions', field: `session-${index}-startsAt`, message: 'Add a valid start time to each session.' };
    }
    if (session.endsAt && (!Number.isFinite(Date.parse(session.endsAt)) || Date.parse(session.endsAt) <= Date.parse(session.startsAt))) {
      return { section: 'sessions', field: `session-${index}-endsAt`, message: 'A session must end after it starts.' };
    }
  }
  if (draft.venue?.directionsUrl && !validLink(draft.venue.directionsUrl)) {
    return { section: 'venue', field: 'venue-directionsUrl', message: 'Enter a valid http or https directions link, or clear it.' };
  }
  const faqIndex = draft.faqs.findIndex(item => !item.question.trim() || !item.answer.trim());
  if (faqIndex >= 0) {
    const field = draft.faqs[faqIndex].question.trim() ? 'answer' : 'question';
    return { section: 'faqs', field: `faq-${faqIndex}-${field}`, message: 'Complete both the question and answer, or remove this FAQ.' };
  }
  for (const [section, links] of [
    ['links', draft.links], ['registry', draft.registry?.links], ['travel', draft.travel?.links],
  ] as const) {
    const index = links?.findIndex(link => !link.label.trim() || !validLink(link.url)) ?? -1;
    if (index < 0 || !links) continue;
    const field = links[index].label.trim() ? 'url' : 'label';
    return { section, field: `${section}-${index}-${field}`, message: field === 'label'
      ? 'Add a name for this link, or remove it.' : 'Enter a valid http or https URL, or remove this link.' };
  }
  if (!parseEventPage(draft)) {
    if (draft.background === 'custom') return { section: 'background', message: 'Check the custom background settings before saving.' };
    if (draft.visibility === 'public' && ['card', 'backdrop'].includes(draft.cover)) {
      return { section: 'visibility', message: 'Choose a theme or garden cover for a public page.' };
    }
    return { section: 'overview', message: 'Some page settings are incomplete. Check your entries before saving.' };
  }
  return null;
}
