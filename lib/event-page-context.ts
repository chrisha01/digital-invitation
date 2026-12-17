import type { GuestFacingInvitation } from './guest-view';
import type { EventPageContext } from '@/components/EventPageView';

export function eventPageContext(inv: GuestFacingInvitation): EventPageContext {
  const date = new Date(inv.event.startsAt);
  let formatted = '';
  if (inv.event.startsAt && Number.isFinite(date.getTime())) {
    try {
      formatted = new Intl.DateTimeFormat('en', {
        dateStyle: 'long', timeStyle: 'short', timeZone: inv.event.timeZone || 'UTC',
      }).format(date);
    } catch {
      formatted = new Intl.DateTimeFormat('en', { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' }).format(date);
    }
  }
  return {
    startsAt: inv.event.startsAt || undefined, endsAt: inv.event.endsAt || undefined,
    timeZone: inv.event.timeZone || 'UTC',
    date: formatted, location: inv.event.location, address: inv.event.address,
    host: inv.event.host, accent: inv.page.accent, headingFont: inv.page.fontHeading,
    cardImage: inv.card.photo, backdropImage: inv.backdrop?.image ?? null, updates: inv.updates,
  };
}
