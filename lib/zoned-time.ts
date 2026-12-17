// Convert a datetime-local value in the selected IANA zone to an instant.
// During a repeated hour use the earlier instant. Reject skipped local times.
export function localTimeToIso(value: string, timeZone: string): string {
  if (!value) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) throw new Error('Choose a valid date and time.');
  const [, year, month, day, hour, minute] = match.map(Number);
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone, timeZoneName: 'shortOffset', hour: '2-digit',
  });
  function offsetAt(instant: number) {
    const name = formatter.formatToParts(instant).find((part) => part.type === 'timeZoneName')?.value ?? '';
    const offset = /^GMT(?:([+-])(\d{1,2})(?::(\d{2}))?)?$/.exec(name);
    if (!offset) throw new Error('Could not resolve the event time zone.');
    return offset[1] ? (offset[1] === '-' ? -1 : 1) * (Number(offset[2]) * 60 + Number(offset[3] || 0)) * 60000 : 0;
  }
  const offsets = new Set([-86400000, 0, 86400000].map((delta) => offsetAt(wall + delta)));
  const candidates = [...offsets].map((offset) => wall - offset)
    .filter((instant) => instant + offsetAt(instant) === wall).sort((a, b) => a - b);
  if (!candidates.length) throw new Error('That local time does not exist in this time zone. Choose another time.');
  return new Date(candidates[0]).toISOString();
}

export function zonedInputValue(value: string, timeZone: string): string {
  if (!value) return '';
  // Older invitations can contain a local wall time without an offset.
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  const part = (name: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === name)?.value ?? '';
  return part('year') + '-' + part('month') + '-' + part('day') + 'T' + part('hour') + ':' + part('minute');
}
