export function money(cents: number): string {
  const dollars = cents / 100;
  return "$" + (Number.isInteger(dollars) ? dollars.toString() : dollars.toFixed(2));
}

function parseDate(iso: string): Date {
  // Dates are plain calendar dates ("2027-01-15"); read them at noon to dodge time-zone shifts.
  return new Date(iso + "T12:00:00");
}

export function shortDate(iso: string): string {
  return parseDate(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function longDate(iso: string): string {
  return parseDate(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
}

export function dateRange(start: string, end: string): string {
  const a = parseDate(start);
  const b = parseDate(end);
  const opts: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric" };
  if (start === end) return a.toLocaleDateString("en-US", { ...opts, year: "numeric" });
  return `${a.toLocaleDateString("en-US", opts)} – ${b.toLocaleDateString("en-US", { ...opts, year: "numeric" })}`;
}

export function compactRange(start: string, end: string): string {
  const a = parseDate(start);
  const b = parseDate(end);
  const year = b.getFullYear();
  if (start === end) return a.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) + ", " + year;
  if (a.getMonth() === b.getMonth()) return `${a.toLocaleDateString("en-US", { month: "short" })} ${a.getDate()}–${b.getDate()}, ${year}`;
  return `${shortDate(start)} – ${shortDate(end)}, ${year}`;
}

/** Today's date in Stony Point, NY, as "YYYY-MM-DD". */
export function troopToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
}

export function daysUntil(iso: string): number {
  const today = parseDate(troopToday());
  return Math.round((parseDate(iso).getTime() - today.getTime()) / 86400000);
}

export const METHOD_LABEL: Record<string, string> = { venmo: "Venmo", zelle: "Zelle", cash: "Cash", check: "Check" };

export const EVENT_TYPES = [
  { id: "campout", label: "Campout" },
  { id: "hike", label: "Hike" },
  { id: "paddling", label: "Paddling" },
  { id: "service", label: "Service" },
  { id: "camp", label: "Summer camp" },
  { id: "other", label: "Other" },
] as const;

/** Venmo payment link with the troop, amount and note filled in. */
export function venmoLink(username: string, cents: number, note: string): string {
  const user = username.replace(/^@/, "").trim();
  const params = new URLSearchParams({ txn: "pay", amount: (cents / 100).toFixed(2), note });
  return `https://venmo.com/${encodeURIComponent(user)}?${params.toString()}`;
}

/** Splits a trip into the parts adults sign up for. */
export function tripParts(start: string, end: string): string[] {
  const a = parseDate(start);
  const b = parseDate(end);
  const day = (d: Date) => d.toLocaleDateString("en-US", { weekday: "long" });
  if (start === end) return ["All day"];
  const parts: string[] = [];
  const d = new Date(a);
  let first = true;
  while (d <= b) {
    const last = d.toDateString() === b.toDateString();
    if (!first) parts.push(last ? `${day(d)} morning` : `${day(d)} day`);
    if (!last) parts.push(`${day(d)} night`);
    first = false;
    d.setDate(d.getDate() + 1);
  }
  return parts;
}
