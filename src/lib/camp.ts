import { money, shortDate } from "./format";

/** Camp prices and dates (the camps table). */
export type CampInfo = {
  deposit_cents: number;
  deposit_due: string | null;
  early_cents: number;
  early_by: string | null;
  regular_cents: number;
  tte_cents: number;
  badges_open_on: string | null;
};

export const CAMP_COLUMNS = "deposit_cents, deposit_due, early_cents, early_by, regular_cents, tte_cents, badges_open_on";

/** One scout's camp record (the camp_scouts table). */
export type CampScout = {
  registration_id: string;
  portal_url: string | null;
  link_sent_on: string | null;
  deposit_paid_on: string | null;
  paid_in_full_on: string | null;
  trail_to_eagle: boolean;
  note: string | null;
};

export const CAMP_SCOUT_COLUMNS = "registration_id, portal_url, link_sent_on, deposit_paid_on, paid_in_full_on, trail_to_eagle, note";

export const EMPTY_CAMP_SCOUT = (registration_id: string): CampScout => ({
  registration_id, portal_url: null, link_sent_on: null, deposit_paid_on: null, paid_in_full_on: null, trail_to_eagle: false, note: null,
});

export type CampStage = "no_link" | "link_ready" | "sent" | "deposit" | "paid";

export function campStage(c: CampScout): CampStage {
  if (c.paid_in_full_on) return "paid";
  if (c.deposit_paid_on) return "deposit";
  if (c.link_sent_on) return "sent";
  if (c.portal_url) return "link_ready";
  return "no_link";
}

export const CAMP_STAGE_LABEL: Record<CampStage, string> = {
  no_link: "No portal link",
  link_ready: "Link not sent",
  sent: "Link sent",
  deposit: "Deposit paid",
  paid: "Paid in full",
};

/** What the camp costs this scout: the early price if paid in full by the early date. */
export function campPrice(camp: CampInfo, c: Pick<CampScout, "paid_in_full_on" | "trail_to_eagle">, today: string): number {
  const early = camp.early_cents > 0 && camp.early_by && (c.paid_in_full_on ? c.paid_in_full_on <= camp.early_by : today <= camp.early_by);
  const base = early ? camp.early_cents : camp.regular_cents || camp.early_cents;
  return base + (c.trail_to_eagle ? camp.tte_cents : 0);
}

/** True while the early price can still be had (paid in full by the early date). */
export function earlyOpen(camp: CampInfo, today: string): boolean {
  return camp.early_cents > 0 && !!camp.early_by && today <= camp.early_by;
}

/** The price a family signing up today would pay. */
export function campPriceNow(camp: CampInfo, today: string): number {
  return earlyOpen(camp, today) ? camp.early_cents : camp.regular_cents || camp.early_cents;
}

/** Price lines for parents, e.g. "$70 deposit by Mar 1". Dates that have passed are left out. */
export function campPriceLines(camp: CampInfo, today: string): string[] {
  const lines: string[] = [];
  if (camp.deposit_cents) {
    const due = camp.deposit_due && camp.deposit_due >= today ? ` by ${shortDate(camp.deposit_due)}` : "";
    lines.push(`${money(camp.deposit_cents)} deposit${due}`);
  }
  if (earlyOpen(camp, today)) {
    lines.push(`${money(camp.early_cents)} if paid in full by ${shortDate(camp.early_by!)}${camp.regular_cents ? `, then ${money(camp.regular_cents)}` : ""}`);
  } else if (camp.regular_cents || camp.early_cents) {
    lines.push(`${money(campPriceNow(camp, today))} in all`);
  }
  if (camp.tte_cents) lines.push(`Trail to Eagle adds ${money(camp.tte_cents)}`);
  return lines;
}

/** The note a leader pastes into a text or email with the scout's portal link. */
export function campMessage(opts: { scoutFirst: string; title: string; portalUrl: string; camp: CampInfo; today: string }): string {
  const { camp } = opts;
  const lines = [
    `Hi! Here is ${opts.scoutFirst}'s own council Parent Portal link for ${opts.title}:`,
    opts.portalUrl,
    "",
    "Use it to pay camp fees on the council's site.",
    ...campPriceLines(camp, opts.today).map((l) => `• ${l}`),
  ];
  if (camp.badges_open_on && camp.badges_open_on >= opts.today) lines.push("", `Merit badge picks open ${shortDate(camp.badges_open_on)}. We'll send a link for those.`);
  lines.push("", "Questions? Just reply to this message.", "Troop 61");
  return lines.join("\n");
}

/** Adult sign-up parts for a camp: a Day and a Night for each date (no night on the last day). */
export function campParts(start: string, end: string): string[] {
  const parts: string[] = [];
  const d = new Date(start + "T12:00:00");
  const b = new Date(end + "T12:00:00");
  while (d <= b) {
    const label = `${d.toLocaleDateString("en-US", { weekday: "short" })} ${d.getMonth() + 1}/${d.getDate()}`;
    parts.push(`${label} day`);
    if (d.toDateString() !== b.toDateString()) parts.push(`${label} night`);
    d.setDate(d.getDate() + 1);
  }
  return parts;
}
