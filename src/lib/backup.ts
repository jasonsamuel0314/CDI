import "server-only";
import { createServiceClient } from "./supabase/server";
import { env } from "./env";
import { csv, scoutName, type RegistrationRow } from "./trips";
import { troopToday } from "./format";

const TABLES = ["settings", "accounts", "scouts", "adults", "events", "event_parts", "registrations", "payments", "adult_signups", "adult_signup_parts"] as const;

/** Everything in the database (except the activity log), as one JSON document. */
export async function exportEverything() {
  const db = createServiceClient();
  const out: Record<string, unknown[]> = {};
  for (const t of TABLES) {
    const { data, error } = await db.from(t).select("*").limit(50000);
    if (error) throw new Error(`Could not read ${t}: ${error.message}`);
    out[t] = data ?? [];
  }
  return { exported_at: new Date().toISOString(), tables: out };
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

export async function sendEmail(to: string[], subject: string, text: string, attachments: { filename: string; content: string }[] = []) {
  if (!env.resendApiKey) throw new Error("RESEND_API_KEY is not set, so email can't be sent.");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.resendApiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: env.emailFrom,
      to,
      subject,
      text,
      attachments: attachments.map((a) => ({ filename: a.filename, content: Buffer.from(a.content, "utf8").toString("base64") })),
    }),
  });
  if (!res.ok) throw new Error(`Email failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
}

async function adminEmails(): Promise<string[]> {
  const { data } = await createServiceClient().from("accounts").select("email").eq("role", "admin").eq("status", "active");
  return (data ?? []).map((a) => a.email);
}

/** Emails a full backup to the troop inbox and records the result. */
export async function runBackup(kind: "weekly" | "manual"): Promise<{ ok: boolean; message: string }> {
  const db = createServiceClient();
  const today = troopToday();
  try {
    const to = env.backupEmailTo ? [env.backupEmailTo] : await adminEmails();
    if (to.length === 0) throw new Error("No backup address (BACKUP_EMAIL_TO) is set.");
    const everything = await exportEverything();
    const counts = Object.entries(everything.tables).map(([t, rows]) => `${t}: ${rows.length}`).join("\n");
    await sendEmail(
      to,
      `Troop 61 trips backup — ${today}`,
      `This is the ${kind === "weekly" ? "weekly" : "requested"} backup of the Troop 61 trips site.\n\n` +
        `troop61-payments-${today}.csv opens in Excel or Google Sheets.\n` +
        `troop61-backup-${today}.json holds everything, for restoring the site.\n\n` +
        `Rows:\n${counts}\n\nKeep these emails: they contain parents' contact details, so don't forward them.`,
      [
        { filename: `troop61-payments-${today}.csv`, content: await paymentsCsv() },
        { filename: `troop61-backup-${today}.json`, content: JSON.stringify(everything, null, 1) },
      ],
    );
    const message = `Sent to ${to.length} address${to.length === 1 ? "" : "es"}`;
    await db.from("backup_log").insert({ kind, ok: true, message });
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
