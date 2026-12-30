import "server-only";
import { createHash } from "node:crypto";
import { sendEmail } from "./email";
import { createServiceClient } from "./supabase/server";
import { env } from "./env";
import { csv, scoutName, type RegistrationRow } from "./trips";
import { troopToday } from "./format";

// Each table and the columns of its primary key (for reading it in a fixed order, page by page).
const TABLES = {
  settings: "id", accounts: "id", scouts: "id", adults: "id", events: "id", event_parts: "id", registrations: "id",
  payments: "id", adult_signups: "id", adult_signup_parts: "adult_signup_id,event_part_id", advancements: "id",
  camps: "event_id", camp_scouts: "registration_id", camp_periods: "id", camp_badges: "id", camp_offerings: "id", camp_picks: "id",
  fee_seasons: "id", fee_scouts: "season_id,scout_id",
} as const;
const PAGE = 1000; // the most rows Supabase returns per request

/** Everything in the database (except the logs), as one JSON document, with each table's row count. */
export async function exportEverything() {
  const db = createServiceClient();
  const out: Record<string, unknown[]> = {};
  const counts: Record<string, number> = {};
  for (const [t, key] of Object.entries(TABLES)) {
    const rows: unknown[] = [];
    for (let from = 0; ; from += PAGE) {
      let q = db.from(t).select("*");
      for (const col of key.split(",")) q = q.order(col);
      const { data, error } = await q.range(from, from + PAGE - 1);
      if (error) throw new Error(`Could not read ${t}: ${error.message}`);
      rows.push(...(data ?? []));
      if (!data || data.length < PAGE) break;
    }
    const { count, error } = await db.from(t).select("*", { count: "exact", head: true });
    if (error) throw new Error(`Could not count ${t}: ${error.message}`);
    if (count !== rows.length) throw new Error(`${t} changed while it was being read. Try again.`);
    out[t] = rows;
    counts[t] = rows.length;
  }
  return { exported_at: new Date().toISOString(), counts, tables: out };
}

async function paymentsCsv(): Promise<string> {
  const db = createServiceClient();
  const { data } = await db
    .from("registrations")
    .select("status, typed_name, parent_name, parent_contact, scouts(first_name, last_name, patrol), events(title, starts_on, cost_cents), payments(amount_cents, method, status, note, reported_at, confirmed_at)")
    .limit(50000);
  type Row = Pick<RegistrationRow, "typed_name" | "scouts" | "status" | "parent_name" | "parent_contact"> & {
    events: { title: string; starts_on: string; cost_cents: number };
    payments: { amount_cents: number; method: string; status: string; note: string | null; reported_at: string; confirmed_at: string | null } | null;
  };
  const rows = ((data ?? []) as unknown as Row[]).sort((a, b) => (a.events.starts_on + scoutName(a)).localeCompare(b.events.starts_on + scoutName(b)));
  return csv([
    ["Event date", "Event", "Scout", "Sign-up", "Cost", "Paid", "Method", "Payment status", "Note", "Parent", "Parent contact"],
    ...rows.map((r) => [
      r.events.starts_on, r.events.title, scoutName(r), r.status, (r.events.cost_cents / 100).toFixed(2),
      r.payments ? (r.payments.amount_cents / 100).toFixed(2) : "", r.payments?.method, r.payments?.status ?? (r.events.cost_cents ? "unpaid" : "free"),
      r.payments?.note, r.parent_name, r.parent_contact,
    ]),
  ]);
}

async function adminEmails(): Promise<string[]> {
  const { data } = await createServiceClient().from("accounts").select("email").eq("role", "admin").eq("status", "active");
  return (data ?? []).map((a) => a.email);
}

/** A fingerprint of the data, the same whatever order the rows come back in. */
function digestOf(tables: Record<string, unknown[]>): string {
  const h = createHash("sha256");
  for (const [t, rows] of Object.entries(tables)) {
    h.update(`${t}\n`);
    for (const r of rows.map((row) => JSON.stringify(row)).sort()) h.update(`${r}\n`);
  }
  return h.digest("hex");
}

/**
 * Emails a full backup to the troop inbox and records the result. A "daily" backup is
 * skipped (nothing sent or logged) when nothing has changed since the last backup that was sent.
 */
export async function runBackup(kind: "weekly" | "daily" | "manual"): Promise<{ ok: boolean; message: string; skipped?: true }> {
  const db = createServiceClient();
  const today = troopToday();
  try {
    const everything = await exportEverything();
    const digest = digestOf(everything.tables);
    if (kind === "daily") {
      const { data: last, error } = await db.from("backup_log").select("digest").eq("ok", true).neq("kind", "keepalive").order("ran_at", { ascending: false }).limit(1).maybeSingle();
      if (error) throw new Error(`Could not read the backup log: ${error.message}`);
      if (last?.digest === digest) return { ok: true, message: "No changes since the last backup", skipped: true };
    }
    const to = env.backupEmailTo ? [env.backupEmailTo] : await adminEmails();
    if (to.length === 0) throw new Error("No backup address (BACKUP_EMAIL_TO) is set.");
    const counts = Object.entries(everything.tables).map(([t, rows]) => `${t}: ${rows.length}`).join("\n");
    await sendEmail(
      to,
      `Troop 61 trips backup — ${today}`,
      `This is the ${kind === "manual" ? "requested" : kind} backup of the Troop 61 trips site.\n\n` +
        `troop61-payments-${today}.csv opens in Excel or Google Sheets.\n` +
        `troop61-backup-${today}.json holds everything, for restoring the site.\n\n` +
        `Rows:\n${counts}\n\nKeep these emails: they contain parents' contact details, so don't forward them.`,
      [
        { filename: `troop61-payments-${today}.csv`, content: await paymentsCsv() },
        { filename: `troop61-backup-${today}.json`, content: JSON.stringify(everything, null, 1) },
      ],
    );
    const message = `Sent to ${to.length} address${to.length === 1 ? "" : "es"}`;
    const logged = await db.from("backup_log").insert({ kind, ok: true, message, digest });
    if (logged.error) return { ok: false, message: `${message}, but it couldn't be recorded: ${logged.error.message}` };
    return { ok: true, message };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Backup failed";
    await db.from("backup_log").insert({ kind, ok: false, message: message.slice(0, 500) });
    // Tell the admins, if email works at all.
    try {
      const admins = await adminEmails();
      if (admins.length) await sendEmail(admins, "Troop 61 trips: backup failed", `The ${kind} backup on ${today} failed:\n\n${message}\n\nOpen Admin → Backups to try again.`);
    } catch {
      /* email itself is down; the failure is still in the backup log */
    }
    return { ok: false, message };
  }
}
