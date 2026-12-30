import { longDate, midSentence, money, troopToday, whenText } from "./format";
import { campPriceLines, type CampInfo } from "./camp";

type AnnouncedEvent = {
  title: string;
  description: string | null;
  location: string | null;
  starts_on: string;
  ends_on: string;
  meet_details: string | null;
  cost_cents: number;
  outside_cents?: number;
  outside_payee?: string | null;
  starts_at?: string | null;
  ends_at?: string | null;
  signup_deadline: string | null;
  what_to_bring: string | null;
  guests_allowed?: boolean;
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * The draft email a leader pastes into a Scoutbook message. Plain tags only (p, b, ul, li, a, br),
 * so it keeps its bold, bullets and link in Scoutbook's editor and nothing odd comes along.
 */
export function announcementHtml(
  event: AnnouncedEvent,
  link: string,
  signer: string,
  opts: { signupsOpen: boolean; venmo: boolean; zelle: boolean; camp?: CampInfo | null },
): string {
  const payBy = [opts.venmo ? "Venmo" : "", opts.zelle ? "Zelle" : ""].filter(Boolean).join(" or ");
  const cost = opts.camp
    ? `${campPriceLines(opts.camp, troopToday()).join("; ")}. Paid on the council's Parent Portal: a leader sends each family their own link after sign-up.`
    : event.cost_cents === 0 && !event.outside_cents
      ? "Free"
      : [
          event.cost_cents
            ? `${money(event.cost_cents)} per scout to the troop. ${payBy ? `Pay by ${payBy} after you sign up.` : "Payment details are on the sign-up page."}`
            : "",
          event.outside_cents
            ? `${event.cost_cents ? "Plus " : ""}${money(event.outside_cents)} per scout, paid ${event.outside_payee ? midSentence(event.outside_payee) : "somewhere else"}${event.cost_cents ? ", not to the troop" : ""}.`
            : "",
        ].filter(Boolean).join(" ");
  const row = (label: string, value: string) => `<li><b>${esc(label)}:</b> ${esc(value)}</li>`;
  const rows = [
    row("When", whenText(event)),
    event.location ? row("Where", event.location) : "",
    event.meet_details ? row("Meet", event.meet_details) : "",
    row("Cost", cost),
    event.guests_allowed ? row("Family", "Family members are welcome. Say how many are coming when you sign up (no names needed).") : "",
    opts.signupsOpen && event.signup_deadline ? row("Sign up by", longDate(event.signup_deadline)) : "",
    event.what_to_bring?.trim() ? row("What to bring", event.what_to_bring.split("\n").map((s) => s.trim()).filter(Boolean).join(", ")) : "",
  ].filter(Boolean);
  const about = (event.description ?? "")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`);
  return [
    `<p><b>${esc(event.title)}${opts.signupsOpen ? ": sign-ups are open!" : ""}</b></p>`,
    "<p>Hi Troop 61 families,</p>",
    ...about,
    `<ul>${rows.join("")}</ul>`,
    `<p><b>${opts.signupsOpen ? "Sign up here" : "Trip page"}:</b> <a href="${esc(link)}">${esc(link)}</a></p>`,
    `<p>Thanks,<br>${esc(signer)}</p>`,
  ].join("");
}
