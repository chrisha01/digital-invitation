type CalendarEvent = {
  title: string;
  startsAt?: string;
  endsAt?: string;
  location?: string;
};

export function eventInstant(value?: string): number | null {
  if (!value) return null;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : null;
}

function stamp(time: number) {
  return new Date(time).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function escapeIcs(value: string) {
  return value.replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');
}

// Fold at UTF-8 character boundaries as required by iCalendar.
function foldLine(line: string) {
  const encoder = new TextEncoder();
  let result = '', part = '', size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (size + bytes > 75) {
      result += part + '\r\n';
      part = ' '; size = 1;
    }
    part += char; size += bytes;
  }
  return result + part;
}

export function eventCalendarLinks(event: CalendarEvent) {
  const start = eventInstant(event.startsAt);
  if (start === null) return null;
  const suppliedEnd = eventInstant(event.endsAt);
  // Calendar providers require a duration. Use one hour when no valid end was supplied.
  const end = suppliedEnd !== null && suppliedEnd > start ? suppliedEnd : start + 3600000;
  if (!Number.isFinite(new Date(end).getTime())) return null;
  const dates = `${stamp(start)}/${stamp(end)}`;
  const params = new URLSearchParams({ action: 'TEMPLATE', text: event.title, dates });
  if (event.location) params.set('location', event.location);
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Gatherly//Event Page//EN',
    'BEGIN:VEVENT', `UID:${encodeURIComponent(event.title)}-${start}@withgatherly.com`,
    `DTSTAMP:${stamp(start)}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`,
    `SUMMARY:${escapeIcs(event.title)}`,
    ...(event.location ? [`LOCATION:${escapeIcs(event.location)}`] : []),
    'END:VEVENT', 'END:VCALENDAR',
  ];
  return {
    google: `https://calendar.google.com/calendar/render?${params}`,
    ics: 'data:text/calendar;charset=utf-8,' + encodeURIComponent(lines.map(foldLine).join('\r\n') + '\r\n'),
  };
}

export function formatEventTime(value: string | undefined, timeZone = 'UTC') {
  const instant = eventInstant(value);
  if (instant === null) return '';
  try {
    return new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short', timeZone }).format(instant);
  } catch {
    return new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(instant);
  }
}
