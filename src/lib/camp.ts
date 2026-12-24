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
  picks_due: string | null;
};

export const CAMP_COLUMNS = "deposit_cents, deposit_due, early_cents, early_by, regular_cents, tte_cents, badges_open_on, picks_due";

/** One scout's camp record (the camp_scouts table). */
export type CampScout = {
  registration_id: string;
  portal_url: string | null;
  link_sent_on: string | null;
  deposit_paid_on: string | null;
  paid_in_full_on: string | null;
  trail_to_eagle: boolean;
  note: string | null;
  family_token: string | null;
};

export const CAMP_SCOUT_COLUMNS = "registration_id, portal_url, link_sent_on, deposit_paid_on, paid_in_full_on, trail_to_eagle, note, family_token";

export const EMPTY_CAMP_SCOUT = (registration_id: string): CampScout => ({
  registration_id, portal_url: null, link_sent_on: null, deposit_paid_on: null, paid_in_full_on: null, trail_to_eagle: false, note: null, family_token: null,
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
export function campMessage(opts: { scoutFirst: string; title: string; portalUrl: string; camp: CampInfo; today: string; familyUrl?: string | null }): string {
  const { camp } = opts;
  const lines = [
    `Hi! Here is ${opts.scoutFirst}'s own council Parent Portal link for ${opts.title}:`,
    opts.portalUrl,
    "",
    "Use it to pay camp fees on the council's site.",
    ...campPriceLines(camp, opts.today).map((l) => `• ${l}`),
  ];
  const opens = camp.badges_open_on && camp.badges_open_on > opts.today ? camp.badges_open_on : null;
  if (opts.familyUrl) {
    const due = camp.picks_due && camp.picks_due >= opts.today ? `, by ${shortDate(camp.picks_due)}` : "";
    lines.push("", `Pick ${opts.scoutFirst}'s merit badges on this page${opens ? ` (opens ${shortDate(opens)})` : ""}${due}:`, opts.familyUrl);
  } else if (opens) {
    lines.push("", `Merit badge picks open ${shortDate(opens)}. We'll send a link for those.`);
  }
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

// ---------------------------------------------------------------------------
// Merit badges: the camp's schedule and each scout's picks
// ---------------------------------------------------------------------------

export type CampDays = "all" | "mon_tue" | "wed_thu";
export type CampPeriod = { id: string; sort: number; label: string };
export type CampBadgeInfo = { id: string; name: string; prereq: boolean; min_age: number | null; fee_cents: number; note: string | null };
export type CampOffering = { id: string; badge_id: string; period_id: string; span: number; days: CampDays; note: string | null };
export type PickStatus = "picked" | "got_in" | "waitlist" | "full";
export type CampPick = { id: string; offering_id: string; status: PickStatus; registration_id?: string; by_family?: boolean; created_at?: string };
export type CampSchedule = { periods: CampPeriod[]; badges: CampBadgeInfo[]; offerings: CampOffering[] };

export const PICK_COLUMNS = "id, registration_id, offering_id, status, by_family, created_at";

export const DAYS_LABEL: Record<CampDays, string> = { all: "", mon_tue: "Mon/Tue", wed_thu: "Wed/Thu" };

export const PICK_LABEL: Record<PickStatus, string> = {
  picked: "Picked",
  got_in: "Got in",
  waitlist: "Waitlist",
  full: "Couldn't get in",
};

/** Lookups for one camp's schedule. */
export function scheduleIndex(s: CampSchedule) {
  const period = new Map(s.periods.map((p) => [p.id, p]));
  const badge = new Map(s.badges.map((b) => [b.id, b]));
  const offering = new Map(s.offerings.map((o) => [o.id, o]));
  const sortOf = (o: CampOffering) => period.get(o.period_id)?.sort ?? 0;
  const bySort = new Map(s.periods.map((p) => [p.sort, p]));
  return { period, badge, offering, sortOf, bySort };
}
export type ScheduleIndex = ReturnType<typeof scheduleIndex>;

/** Do two classes meet at the same time? Same rule as camp_overlaps() in the database. */
export function offeringsOverlap(a: CampOffering, b: CampOffering, ix: ScheduleIndex): boolean {
  const sa = ix.sortOf(a), sb = ix.sortOf(b);
  return sa <= sb + b.span - 1 && sb <= sa + a.span - 1 && (a.days === "all" || b.days === "all" || a.days === b.days);
}

export type BadgeFee = { name: string; cents: number };

/** Supply fees of the badges each scout got into, by registration. A two-period class counts once. */
export function badgeFees(picks: CampPick[], s: CampSchedule): Record<string, BadgeFee[]> {
  const ix = scheduleIndex(s);
  const out: Record<string, BadgeFee[]> = {};
  for (const p of picks) {
    if (p.status !== "got_in" || !p.registration_id) continue;
    const o = ix.offering.get(p.offering_id);
    const b = o ? ix.badge.get(o.badge_id) : undefined;
    if (!b || !b.fee_cents) continue;
    (out[p.registration_id] ??= []).push({ name: b.name, cents: b.fee_cents });
  }
  return out;
}

/** Do two classes share a period (any days)? The redo rule after a full class, as in camp_family_can_pick(). */
export function periodsOverlap(a: CampOffering, b: CampOffering, ix: ScheduleIndex): boolean {
  const sa = ix.sortOf(a), sb = ix.sortOf(b);
  return sa <= sb + b.span - 1 && sb <= sa + a.span - 1;
}

/** "Lifesaving", "Lifesaving (Mon/Tue)", with the two periods for a two-period class. */
export function offeringLabel(o: CampOffering, ix: ScheduleIndex, opts: { details?: boolean } = {}): string {
  const b = ix.badge.get(o.badge_id);
  const parts = [b?.name ?? "Class"];
  if (opts.details && b?.prereq) parts[0] += " ★";
  const extra: string[] = [];
  if (o.days !== "all") extra.push(DAYS_LABEL[o.days]);
  if (o.span === 2) {
    const next = ix.bySort.get(ix.sortOf(o) + 1);
    extra.push(`2 periods${next ? `, continues ${next.label}` : ""}`);
  }
  if (opts.details) {
    if (b?.min_age) extra.push(`age ${b.min_age}+`);
    if (b?.fee_cents) extra.push(`${money(b.fee_cents)} fee`);
    if (o.note) extra.push(o.note);
  }
  return extra.length ? `${parts[0]} (${extra.join(", ")})` : parts[0];
}

export type PeriodLine = {
  /** Which part of the week this line is for. */
  half: CampDays;
  /** The live pick on this line, if any. */
  pick?: CampPick;
  /** Classes the scout can choose on this line. */
  options: CampOffering[];
};

export type PeriodView = {
  period: CampPeriod;
  /** A two-period class from the period before, running into this one. */
  continues?: CampPick;
  /** Picks for this time that couldn't get in (shown in orange). */
  full: CampPick[];
  lines: PeriodLine[];
};

const live = (p: CampPick) => p.status !== "full";

/** One row per class period, with what the scout has and what they can still choose. */
export function periodViews(s: CampSchedule, picks: CampPick[]): PeriodView[] {
  const ix = scheduleIndex(s);
  const off = (p: CampPick) => ix.offering.get(p.offering_id);
  const livePicks = picks.filter((p) => live(p) && off(p));
  const locked = livePicks.filter((p) => p.status !== "picked");
  const fullIds = new Set(picks.filter((p) => p.status === "full").map((p) => p.offering_id));
  // A class can be chosen unless it clashes with one already registered, or it was already full.
  const choosable = (o: CampOffering) => !fullIds.has(o.id) && !locked.some((p) => offeringsOverlap(off(p)!, o, ix));

  return [...s.periods].sort((a, b) => a.sort - b.sort).map((period) => {
    const starting = s.offerings.filter((o) => o.period_id === period.id && (o.span === 1 || ix.bySort.has(period.sort + 1)));
    const covering = livePicks.filter((p) => {
      const o = off(p)!;
      const st = ix.sortOf(o);
      return st <= period.sort && period.sort <= st + o.span - 1;
    });
    const startsHere = (p: CampPick) => off(p)!.period_id === period.id;
    const full = picks.filter((p) => p.status === "full" && off(p)?.period_id === period.id);
    const view: PeriodView = { period, full, lines: [] };
    const allWeek = covering.find((p) => off(p)!.days === "all");
    if (allWeek && !startsHere(allWeek)) return { ...view, continues: allWeek };
    if (allWeek) return { ...view, lines: [{ half: "all", pick: allWeek, options: starting.filter((o) => o.id === allWeek.offering_id || choosable(o)) }] };

    const halves = (["mon_tue", "wed_thu"] as const).map((half) => ({ half, pick: covering.find((p) => off(p)!.days === half) }));
    if (!halves.some((h) => h.pick)) return { ...view, lines: [{ half: "all", options: starting.filter(choosable) }] };
    for (const h of halves) {
      if (h.pick && !startsHere(h.pick)) {
        view.continues = h.pick;
        continue;
      }
      // A line with a pick can switch to any class at this time; an empty half only to that half.
      const options = h.pick
        ? starting.filter((o) => o.id === h.pick!.offering_id || choosable(o))
        : starting.filter((o) => o.days === h.half && choosable(o));
      if (h.pick || options.length) view.lines.push({ half: h.half, pick: h.pick, options });
    }
    return view;
  });
}

export type PickProgress = {
  picked: number;
  toRegister: number;
  gotIn: number;
  waitlist: number;
  /** Full picks with nothing picked in their place yet. */
  waitingOnFamily: number;
  /** Periods with no class at all. */
  openPeriods: number;
};

export function pickProgress(s: CampSchedule, picks: CampPick[]): PickProgress {
  const ix = scheduleIndex(s);
  const livePicks = picks.filter((p) => live(p) && ix.offering.has(p.offering_id));
  const covered = new Set<number>();
  for (const p of livePicks) {
    const o = ix.offering.get(p.offering_id)!;
    for (let i = 0; i < o.span; i++) covered.add(ix.sortOf(o) + i);
  }
  const waitingOnFamily = picks.filter((p) => {
    const o = ix.offering.get(p.offering_id);
    return p.status === "full" && o && !livePicks.some((l) => periodsOverlap(ix.offering.get(l.offering_id)!, o, ix));
  }).length;
  return {
    picked: livePicks.length,
    toRegister: livePicks.filter((p) => p.status === "picked").length,
    gotIn: livePicks.filter((p) => p.status === "got_in").length,
    waitlist: livePicks.filter((p) => p.status === "waitlist").length,
    waitingOnFamily,
    openPeriods: s.periods.filter((p) => !covered.has(p.sort)).length,
  };
}

/** Is this pick a family's new choice after a class was full at that time? */
export function isRepick(p: CampPick, picks: CampPick[], s: CampSchedule): boolean {
  if (p.status !== "picked" || !p.by_family) return false;
  const ix = scheduleIndex(s);
  const o = ix.offering.get(p.offering_id);
  return !!o && picks.some((f) => f.status === "full" && ix.offering.has(f.offering_id) && periodsOverlap(ix.offering.get(f.offering_id)!, o, ix));
}

/** Reminder for a family that hasn't picked badges yet. */
export function campReminder(opts: { scoutFirst: string; title: string; familyUrl: string; picksDue: string | null; today: string }): string {
  const due = opts.picksDue && opts.picksDue >= opts.today ? ` by ${shortDate(opts.picksDue)}` : "";
  return [
    `Hi! Please pick ${opts.scoutFirst}'s merit badges for ${opts.title}${due}:`,
    opts.familyUrl,
    "",
    "Choose one badge for each class period. Leaders will register them once camp is paid in full.",
    "",
    "Troop 61",
  ].join("\n");
}

// ---------------------------------------------------------------------------
// The schedule editor's working copy (also what Claude reads out of a schedule PDF)
// ---------------------------------------------------------------------------

/** What a cell in the schedule grid holds for one badge and one period. */
export type CellValue = "" | "all" | "all2" | "mon_tue" | "wed_thu" | "both_halves";

export const CELL_LABEL: Record<CellValue, string> = {
  "": "–",
  all: "✓",
  all2: "✓ 2 periods",
  mon_tue: "Mon/Tue",
  wed_thu: "Wed/Thu",
  both_halves: "Mon/Tue or Wed/Thu",
};

export type DraftBadge = {
  key: string;
  name: string;
  prereq: boolean;
  min_age: number | null;
  fee_cents: number;
  note: string;
  /** One cell per period, in period order. */
  cells: CellValue[];
  /** Claude wasn't sure about this row. */
  unsure?: boolean;
};

export type ScheduleDraft = { periods: string[]; badges: DraftBadge[] };

/** The saved schedule, as the editor's grid. */
export function draftFromSchedule(s: CampSchedule): ScheduleDraft {
  const periods = [...s.periods].sort((a, b) => a.sort - b.sort);
  const col = new Map(periods.map((p, i) => [p.id, i]));
  const badges = [...s.badges].sort((a, b) => a.name.localeCompare(b.name)).map((b): DraftBadge => {
    const cells: CellValue[] = periods.map(() => "");
    for (const o of s.offerings.filter((x) => x.badge_id === b.id)) {
      const i = col.get(o.period_id);
      if (i === undefined) continue;
      const v: CellValue = o.days === "all" ? (o.span === 2 ? "all2" : "all") : o.days;
      cells[i] = (cells[i] === "mon_tue" && v === "wed_thu") || (cells[i] === "wed_thu" && v === "mon_tue") ? "both_halves" : v;
    }
    const note = s.offerings.find((x) => x.badge_id === b.id && x.note)?.note ?? b.note ?? "";
    return { key: b.id, name: b.name, prereq: b.prereq, min_age: b.min_age, fee_cents: b.fee_cents, note, cells };
  });
  return { periods: periods.map((p) => p.label), badges };
}

/** The grid as the database's save_camp_schedule() input. */
export function scheduleInput(d: ScheduleDraft) {
  return {
    periods: d.periods.map((label) => ({ label: label.trim() })),
    badges: d.badges.map((b) => ({
      name: b.name.trim(),
      prereq: b.prereq,
      min_age: b.min_age,
      fee_cents: b.fee_cents,
      note: b.note.trim() || null,
      offerings: b.cells.flatMap((c, i) => {
        const period = i + 1;
        if (c === "all") return [{ period, span: 1, days: "all" }];
        if (c === "all2") return [{ period, span: 2, days: "all" }];
        if (c === "mon_tue" || c === "wed_thu") return [{ period, span: 1, days: c }];
        if (c === "both_halves") return [{ period, span: 1, days: "mon_tue" }, { period, span: 1, days: "wed_thu" }];
        return [];
      }),
    })),
  };
}
