import { eventPageSections, parseEventPage, type EventPageConfig } from './event-page';
import { getEventPageIssue } from './event-page-validation';
import type { EventPageContext } from '@/components/EventPageView';

export type EventPageReadinessItem = {
  id: string;
  label: string;
  detail: string;
  status: 'ready' | 'required' | 'suggested';
};

/** Suggestions never prevent publishing. The shared snapshot validator remains authoritative. */
export function getEventPageReadiness(config: EventPageConfig, event: EventPageContext): EventPageReadinessItem[] {
  const issue = getEventPageIssue(config);
  const valid = Boolean(parseEventPage(config));
  const hidden = new Set(config.hiddenSections ?? []);
  if (!config.showUpdates) hidden.add('updates');
  const publicPage = config.visibility === 'public';
  const hasLocation = publicPage ? Boolean(config.publicArea?.trim()) : Boolean(event.location || event.address);
  const content: Record<string, boolean> = {
    schedule: config.schedule.some(item => Boolean(item.title.trim())),
    sessions: Boolean(config.sessions?.some(item => item.title.trim() && item.startsAt)),
    location: hasLocation || Boolean(config.locationNotes.trim()),
    venue: Boolean(config.venue && Object.values(config.venue).some(value => value.trim())),
    details: Boolean(config.details?.parking?.trim() || config.details?.accessibility?.trim()),
    links: Boolean(config.links?.some(link => link.label.trim() && link.url.trim())),
    faqs: config.faqs.some(item => Boolean(item.question.trim() && item.answer.trim())),
    updates: config.showUpdates && event.updates.length > 0,
    registry: Boolean(config.registry?.note.trim() || config.registry?.links.length),
    dressCode: Boolean(config.dressCode?.text.trim() || config.dressCode?.colors.length || config.details?.dressCode?.trim()),
    travel: Boolean(config.travel?.text.trim() || config.travel?.links.length || config.details?.travel?.trim()),
    gallery: Boolean(config.gallery?.length),
    recap: Boolean(config.recap?.enabled && (config.recap.title.trim() || config.recap.message.trim())),
  };
  const hasContent = eventPageSections(config).some(key => !hidden.has(key) && content[key]);
  return [
    {
      id: 'valid', label: 'Page details and links',
      detail: valid ? 'Required fields are complete.' : issue?.message ?? 'Check incomplete page settings before publishing.',
      status: valid ? 'ready' : 'required',
    },
    {
      id: 'visibility', label: 'Visibility',
      detail: publicPage ? 'Anyone can discover this page after publishing.' : 'Only invited guests and hosts can open this page.',
      status: 'ready',
    },
    {
      id: 'introduction', label: 'Introduction',
      detail: config.description.trim() ? 'An introduction is included.' : 'Add a short welcome so guests know what to expect.',
      status: config.description.trim() ? 'ready' : 'suggested',
    },
    {
      id: 'location', label: 'Location',
      detail: hasLocation ? 'A location is available to this audience.' : publicPage
        ? 'Add a public city or area if guests should see a location.' : 'Add the venue to the invitation if guests need directions.',
      status: hasLocation ? 'ready' : 'suggested',
    },
    {
      id: 'sections', label: 'Guest information',
      detail: hasContent ? 'At least one enabled section has content.' : 'Consider adding a schedule, FAQ, or arrival notes.',
      status: hasContent ? 'ready' : 'suggested',
    },
  ];
}
