import { troopToday } from "./format";
import type { PayState } from "@/components/ui";

export type EventRow = {
  id: string;
  public_code: string;
  title: string;
  event_type: string;
  description: string | null;
  location: string | null;
  starts_on: string;
  ends_on: string;
  meet_details: string | null;
  cost_cents: number;
  outside_cents: number;
  guests_allowed: boolean;
  outside_payee: string | null;
  outside_url: string | null;
  starts_at: string | null; // "HH:MM:SS"
  ends_at: string | null;
  signup_deadline: string | null;
  max_scouts: number | null;
  what_to_bring: string | null;
  leader_in_charge: string | null;
  status: "draft" | "open" | "cancelled";
  auto_archive: boolean;
  archived_at: string | null;
};

export type PaymentRow = {
  id: string;
  amount_cents: number;
  method: "venmo" | "zelle" | "cash" | "check";
  note: string | null;
  status: "reported" | "confirmed" | "not_received";
  entered_by: "parent" | "leader";
  reported_at: string;
  confirmed_at: string | null;
  confirmed_by: string | null;
};

export type RegistrationRow = {
  id: string;
  scout_id: string | null;
  typed_name: string | null;
  parent_name: string | null;
  parent_contact: string | null;
  source: "link" | "leader";
  status: "going" | "withdrawn";
  guests: number;
  created_at: string;
  scouts: { first_name: string; last_name: string; patrol: string | null } | null;
  payments: PaymentRow | PaymentRow[] | null;
};

export const EVENT_COLUMNS =
  "id, public_code, title, event_type, description, location, starts_on, ends_on, meet_details, cost_cents, guests_allowed, outside_cents, outside_payee, outside_url, starts_at, ends_at, signup_deadline, max_scouts, what_to_bring, leader_in_charge, status, auto_archive, archived_at";

export const REG_COLUMNS =
  "id, scout_id, typed_name, parent_name, parent_contact, source, status, guests, created_at, scouts(first_name, last_name, patrol), payments(id, amount_cents, method, note, status, entered_by, reported_at, confirmed_at, confirmed_by)";

export function isArchived(e: Pick<EventRow, "archived_at" | "auto_archive" | "ends_on">): boolean {
  return !!e.archived_at || (e.auto_archive && e.ends_on < troopToday());
}

export function paymentOf(r: Pick<RegistrationRow, "payments">): PaymentRow | null {
  if (!r.payments) return null;
  return Array.isArray(r.payments) ? r.payments[0] ?? null : r.payments;
}

export function payState(r: Pick<RegistrationRow, "payments">, costCents: number): PayState {
  const p = paymentOf(r);
  if (p) return p.status;
  return costCents === 0 ? "free" : "unpaid";
}

export function scoutName(r: Pick<RegistrationRow, "scouts" | "typed_name">): string {
  if (r.scouts) return `${r.scouts.first_name} ${r.scouts.last_name}`;
  return r.typed_name ?? "Unknown scout";
}

export function sortByName<T extends Pick<RegistrationRow, "scouts" | "typed_name">>(rows: T[]): T[] {
  const key = (r: T) => (r.scouts ? `${r.scouts.last_name} ${r.scouts.first_name}` : r.typed_name ?? "").toLowerCase();
  return [...rows].sort((a, b) => key(a).localeCompare(key(b)));
}

/** Scouting year runs September through August. Returns the year it starts in. */
export function scoutingYear(iso: string): number {
  const [y, m] = iso.split("-").map(Number);
  return m >= 9 ? y : y - 1;
}

export function csv(rows: (string | number | null | undefined)[][]): string {
  const cell = (v: string | number | null | undefined) => {
    const s = v === null || v === undefined ? "" : String(v);
    // Guard against spreadsheet formula injection from typed-in names and notes.
    const safe = /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

export function csvResponse(body: string, filename: string): Response {
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
