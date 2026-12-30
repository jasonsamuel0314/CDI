import { longDate, money, troopToday } from "./format";

export type FeeSeason = {
  id: string;
  public_code: string;
  name: string;
  amount_cents: number;
  starts_on: string;
  ends_on: string;
  due_on: string;
  status: "open" | "closed";
};

export type FeeScoutRow = {
  season_id: string;
  scout_id: string;
  amount_cents: number | null;
  waived: boolean;
  waive_note: string | null;
  method: string | null;
  note: string | null;
  pay_status: "reported" | "confirmed" | "not_received" | null;
  paid_cents: number | null;
  entered_by: "parent" | "leader" | null;
  reported_at: string | null;
  confirmed_at: string | null;
};

/** What a scout's fee looks like to leaders. "waived" is never shown to parents. */
export type FeeState = "paid" | "reported" | "not_received" | "due" | "overdue" | "waived";

export function feeOwed(season: Pick<FeeSeason, "amount_cents">, row?: Pick<FeeScoutRow, "amount_cents" | "waived"> | null): number {
  if (row?.waived) return 0;
  return row?.amount_cents ?? season.amount_cents;
}

export function feeState(season: Pick<FeeSeason, "amount_cents" | "due_on">, row?: FeeScoutRow | null, today = troopToday()): FeeState {
  if (feeOwed(season, row) === 0) return "waived";
  if (row?.pay_status === "confirmed") return "paid";
  if (row?.pay_status === "reported") return "reported";
  if (row?.pay_status === "not_received") return "not_received";
  return today > season.due_on ? "overdue" : "due";
}

/**
 * The scouting season a date falls in: September through June ("2026–27"). The suggested due
 * date is October 1, or 30 days from today when the season is already under way.
 */
export function seasonFor(today = troopToday()) {
  const [y, m] = today.split("-").map(Number);
  const start = m >= 7 ? y : y - 1;
  const inMonth = new Date(`${today}T12:00:00Z`);
  inMonth.setUTCDate(inMonth.getUTCDate() + 30);
  const later = inMonth.toISOString().slice(0, 10);
  const oct = `${start}-10-01`;
  return {
    label: `${start}–${String((start + 1) % 100).padStart(2, "0")}`,
    starts_on: `${start}-09-01`,
    ends_on: `${start + 1}-06-30`,
    due_on: later > oct ? later : oct,
  };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The Scoutbook message for families who haven't paid. Plain tags only, like the trip announcement. */
export function feeReminderHtml(season: Pick<FeeSeason, "name" | "amount_cents" | "due_on">, link: string, signer: string, pay: { venmo: boolean; zelle: boolean }, overdue: boolean): string {
  const payBy = [pay.venmo ? "Venmo" : "", pay.zelle ? "Zelle" : ""].filter(Boolean).join(" or ");
  return [
    `<p>Hi Troop 61 families,</p>`,
    `<p>${overdue ? "A reminder: the" : "The"} <b>${esc(season.name)}</b> is <b>${esc(money(season.amount_cents))} per scout</b>${overdue ? ", and it was due" : ", due"} <b>${esc(longDate(season.due_on))}</b>.</p>`,
    `<p>Open this link, tap your scout to see whether they're paid, and pay${payBy ? ` by ${esc(payBy)}` : ""} right there:<br><a href="${esc(link)}">${esc(link)}</a></p>`,
    `<p>If you've already paid, thank you! It shows as paid once a leader checks the troop account. If the fee is hard for your family this year, just message me. We'll work it out privately.</p>`,
    `<p>Thanks,<br>${esc(signer)}</p>`,
  ].join("");
}

export type FeeScout = { id: string; first_name: string; last_name: string; patrol: string | null; active: boolean };
/** owed: what the scout owes now; for a paid or reported fee, the amount that was actually reported. */
export type FeeEntry = { scout: FeeScout; row: FeeScoutRow | null; state: FeeState; owed: number };

/**
 * Everyone on a season's list. While it's open: every active scout, plus anyone with a payment
 * recorded who has since left the troop (the money still counts). Once closed: the scouts saved
 * when it closed, so later joiners and leavers don't change an old season. Sorted by name.
 */
export function feeRoster(season: FeeSeason, scouts: FeeScout[], rows: FeeScoutRow[], today = troopToday()): FeeEntry[] {
  const mine = new Map(rows.filter((r) => r.season_id === season.id).map((r) => [r.scout_id, r]));
  return scouts
    .filter((s) => (season.status === "closed" ? mine.has(s.id) : s.active || mine.get(s.id)?.pay_status))
    .map((scout) => {
      const row = mine.get(scout.id) ?? null;
      const state = feeState(season, row, today);
      const owed = (state === "paid" || state === "reported") && row?.paid_cents != null ? row.paid_cents : feeOwed(season, row);
      return { scout, row, state, owed };
    })
    .sort((a, b) => (a.scout.first_name + a.scout.last_name).localeCompare(b.scout.first_name + b.scout.last_name));
}

export function feeTotals(entries: FeeEntry[]) {
  const t = { paid: 0, reported: 0, notPaid: 0, overdue: 0, waived: 0, collected: 0, expected: 0 };
  for (const e of entries) {
    if (e.state === "waived") { t.waived++; continue; }
    t.expected += e.owed;
    if (e.state === "paid") { t.paid++; t.collected += e.owed; }
    else if (e.state === "reported") t.reported++;
    else { t.notPaid++; if (e.state === "overdue") t.overdue++; }
  }
  return t;
}

export const FEE_SEASON_COLUMNS = "id, public_code, name, amount_cents, starts_on, ends_on, due_on, status";
export const FEE_ROW_COLUMNS = "season_id, scout_id, amount_cents, waived, waive_note, method, note, pay_status, paid_cents, entered_by, reported_at, confirmed_at";
