import "server-only";
import { env } from "./env";
import { sendEmail } from "./email";
import { nextDay, timedSpan } from "./ics";
import { midSentence, money, whenText } from "./format";
import type { OpenEvent } from "@/app/trip/[code]/types";

/** A single plain email address, nothing else (no lists, names or line breaks). */
const EMAIL = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}$/;

export function asEmail(contact: string): string | null {
  const c = contact.trim();
  return EMAIL.test(c) ? c : null;
}

function googleLink(e: OpenEvent, tripUrl: string): string {
  const span = timedSpan({ startsOn: e.starts_on, endsOn: e.ends_on, startsAt: e.starts_at, endsAt: e.ends_at });
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: `${e.troop_name}: ${e.title}`,
    dates: span ? `${span.start}/${span.end}` : `${e.starts_on.replaceAll("-", "")}/${nextDay(e.ends_on).replaceAll("-", "")}`,
    ...(span ? { ctz: "America/New_York" } : {}),
    details: [e.meet_details, tripUrl].filter(Boolean).join("\n\n"),
    location: e.location ?? "",
  });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

/** "You're signed up" email, with links to add the trip to a calendar. */
export async function sendSignupEmail(to: string, code: string, e: OpenEvent, names: string[], amountCents: number, guests = 0) {
  const tripUrl = `${env.siteUrl}/trip/${code}`;
  const who = names.length === 0 ? "Your scout is" : names.length === 1 ? `${names[0]} is` : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]} are`;
  const lines = [
    `${who} signed up for ${e.title}.`,
    "",
    `When: ${whenText(e)}`,
    e.location ? `Where: ${e.location}` : "",
    guests ? `Family members coming: ${guests}` : "",
    e.meet_details ? `Meet: ${e.meet_details}` : "",
    amountCents > 0 ? `Amount due: ${money(amountCents)} (report your payment on the trip page once you've paid)` : "",
    e.outside_cents ? `Also: ${money(e.outside_cents)} per scout, paid ${e.outside_payee ? midSentence(e.outside_payee) : "somewhere else"}, not to the troop${e.outside_url ? ` (${e.outside_url})` : ""}` : "",
    e.event_type === "camp" ? "Paying for camp: a leader will send you your own link to the council's Parent Portal. You pay there, not to the troop." : "",
    "",
    "Add it to your calendar:",
    `  iPhone, Mac or Outlook: ${tripUrl}/calendar.ics`,
    `  Google Calendar: ${googleLink(e, tripUrl)}`,
    "",
    `Trip details and what to bring: ${tripUrl}`,
    "",
    `${e.troop_name}`,
    "You got this email because it was entered on a trip sign-up. If that wasn't you, you can ignore it.",
  ];
  await sendEmail([to], `Signed up: ${e.title}`, lines.filter((l, i, a) => l !== "" || a[i - 1] !== "").join("\n"));
}
