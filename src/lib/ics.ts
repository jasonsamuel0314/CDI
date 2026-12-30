/** Builds iCalendar (.ics) text. Trips are all-day unless they have a start time (Stony Point time). */
export type IcsEvent = {
  uid: string;
  title: string;
  startsOn: string; // YYYY-MM-DD
  endsOn: string; // YYYY-MM-DD, inclusive
  startsAt?: string | null; // "HH:MM", Stony Point time
  endsAt?: string | null;
  location?: string | null;
  description?: string | null;
  url?: string | null;
  cancelled?: boolean;
};

function esc(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Lines longer than 75 bytes must be folded. */
function fold(line: string): string {
  const out: string[] = [];
  let rest = line;
  while (Buffer.byteLength(rest) > 74) {
    let cut = 74;
    while (Buffer.byteLength(rest.slice(0, cut)) > 74) cut--;
    out.push(rest.slice(0, cut));
    rest = " " + rest.slice(cut);
  }
  out.push(rest);
  return out.join("\r\n");
}

const day = (iso: string) => iso.replaceAll("-", "");

const TZ = "America/New_York";
// New York's rules since 2007, so calendars that need the zone spelled out (Outlook) get it.
const VTIMEZONE = [
  "BEGIN:VTIMEZONE", `TZID:${TZ}`,
  "BEGIN:DAYLIGHT", "TZOFFSETFROM:-0500", "TZOFFSETTO:-0400", "TZNAME:EDT", "DTSTART:20070311T020000", "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU", "END:DAYLIGHT",
  "BEGIN:STANDARD", "TZOFFSETFROM:-0400", "TZOFFSETTO:-0500", "TZNAME:EST", "DTSTART:20071104T020000", "RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU", "END:STANDARD",
  "END:VTIMEZONE",
];

/**
 * Start and end as local "YYYYMMDDTHHMMSS" (Stony Point time), or null for an all-day trip.
 * With no end time, a one-day trip lasts 2 hours and a longer one ends at noon on its last day.
 */
export function timedSpan(e: { startsOn: string; endsOn: string; startsAt?: string | null; endsAt?: string | null }): { start: string; end: string } | null {
  if (!e.startsAt || !/^\d{2}:\d{2}/.test(e.startsAt)) return null;
  const hm = (t: string) => t.slice(0, 5).replace(":", "") + "00";
  const start = `${day(e.startsOn)}T${hm(e.startsAt)}`;
  if (e.endsAt && /^\d{2}:\d{2}/.test(e.endsAt)) return { start, end: `${day(e.endsOn)}T${hm(e.endsAt)}` };
  if (e.startsOn !== e.endsOn) return { start, end: `${day(e.endsOn)}T120000` };
  const [h, m] = e.startsAt.split(":").map(Number);
  const endMin = Math.min(h * 60 + m + 120, 23 * 60 + 59);
  return { start, end: `${day(e.endsOn)}T${String(Math.floor(endMin / 60)).padStart(2, "0")}${String(endMin % 60).padStart(2, "0")}00` };
}

export function nextDay(iso: string): string {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

export function buildIcs(calName: string, events: IcsEvent[]): string {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Troop 61 Stony Point//Trips//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${esc(calName)}`,
    "X-PUBLISHED-TTL:PT6H",
    "REFRESH-INTERVAL;VALUE=DURATION:PT6H",
  ];
  if (events.some((e) => timedSpan(e))) lines.push(...VTIMEZONE);
  for (const e of events) {
    const span = timedSpan(e);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${e.uid}@troop61stonypointny.com`,
      `DTSTAMP:${stamp}`,
      ...(span
        ? [`DTSTART;TZID=${TZ}:${span.start}`, `DTEND;TZID=${TZ}:${span.end}`]
        : [`DTSTART;VALUE=DATE:${day(e.startsOn)}`, `DTEND;VALUE=DATE:${day(nextDay(e.endsOn))}`]),
      `SUMMARY:${esc((e.cancelled ? "CANCELLED: " : "") + e.title)}`,
    );
    if (e.location) lines.push(`LOCATION:${esc(e.location)}`);
    const desc = [e.description, e.url].filter(Boolean).join("\n\n");
    if (desc) lines.push(`DESCRIPTION:${esc(desc)}`);
    if (e.url) lines.push(`URL:${e.url}`);
    lines.push(`STATUS:${e.cancelled ? "CANCELLED" : "CONFIRMED"}`, "TRANSP:TRANSPARENT", "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

export function icsResponse(body: string, filename: string): Response {
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="${filename}"`,
      "Cache-Control": "private, max-age=900",
    },
  });
}
