export interface CalItem { id: string; title: string; start: string; end: string; allDay: boolean; location?: string; notes?: string }

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const utc = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
const compact = (day: string) => day.slice(0, 10).replace(/-/g, '');
function nextDay(day: string): string {
  const [y, m, d] = day.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}
/** The calendar format caps lines at 75 bytes; longer ones continue after a space. */
function fold(line: string): string {
  const enc = new TextEncoder(); const out: string[] = []; let cur = '', size = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (size + n > 74) { out.push(cur); cur = ' '; size = 1; }
    cur += ch; size += n;
  }
  return [...out, cur].join('\r\n');
}

/** Builds an .ics file that Google Calendar, Apple Calendar and Outlook can all import. */
export function toIcs(name: string, items: CalItem[]): string {
  const stamp = utc(new Date().toISOString());
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Forensica//Team calendar//EN', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${esc(name)}`];
  for (const i of items) {
    lines.push('BEGIN:VEVENT', `UID:${i.id}@forensica`, `DTSTAMP:${stamp}`,
      // All-day events end on the following day in this format.
      ...(i.allDay ? [`DTSTART;VALUE=DATE:${compact(i.start)}`, `DTEND;VALUE=DATE:${compact(nextDay(i.end))}`] : [`DTSTART:${utc(i.start)}`, `DTEND:${utc(i.end)}`]),
      `SUMMARY:${esc(i.title)}`, ...(i.location ? [`LOCATION:${esc(i.location)}`] : []), ...(i.notes ? [`DESCRIPTION:${esc(i.notes)}`] : []), 'END:VEVENT');
  }
  return [...lines, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}

/** A link that opens Google Calendar with the event already filled in. */
export function googleLink(i: CalItem): string {
  const dates = i.allDay ? `${compact(i.start)}/${compact(nextDay(i.end))}` : `${utc(i.start)}/${utc(i.end)}`;
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: 'TEMPLATE', text: i.title, dates, location: i.location ?? '', details: i.notes ?? '' })}`;
}
