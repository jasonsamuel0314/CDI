import "server-only";
import { env } from "./env";
import { sendEmail } from "./email";
import { nextDay } from "./ics";
import { dateRange, money } from "./format";
import type { OpenEvent } from "@/app/trip/[code]/types";

/** A single plain email address, nothing else (no lists, names or line breaks). */
const EMAIL = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}$/;

export function asEmail(contact: string): string | null {
  const c = contact.trim();
  return EMAIL.test(c) ? c : null;
}

function googleLink(e: OpenEvent, tripUrl: string): string {
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: `${e.troop_name}: ${e.title}`,
    dates: `${e.starts_on.replaceAll("-", "")}/${nextDay(e.ends_on).replaceAll("-", "")}`,
    details: [e.meet_details, tripUrl].filter(Boolean).join("\n\n"),
    location: e.location ?? "",
  });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

/** "You're signed up" email, with links to add the trip to a calendar. */
export async function sendSignupEmail(to: string, code: string, e: OpenEvent, names: string[], amountCents: number) {
  const tripUrl = `${env.siteUrl}/trip/${code}`;
  const who = names.length === 0 ? "Your scout is" : names.length === 1 ? `${names[0]} is` : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]} are`;
  const lines = [
    `${who} signed up for ${e.title}.`,
    "",
    `When: ${dateRange(e.starts_on, e.ends_on)}`,
    e.location ? `Where: ${e.location}` : "",
    e.meet_details ? `Meet: ${e.meet_details}` : "",
    amountCents > 0 ? `Amount due: ${money(amountCents)} (report your payment on the trip page once you've paid)` : "",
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
