#!/usr/bin/env node
/**
 * Turns a backup file (troop61-backup-YYYY-MM-DD.json, from the backup email or
 * Admin → Download everything) into one SQL file that puts every table back as it was.
 *
 *   node scripts/restore-backup.mjs troop61-backup-2026-12-27.json > restore.sql
 *
 * Then run restore.sql in Supabase → SQL Editor. It runs as one transaction: if anything
 * is wrong, nothing changes. Every table is emptied and refilled from the backup (a table
 * an older backup doesn't have yet is left empty, as it was then). Leader logins
 * (auth.users) aren't touched, so restore into the same Supabase project the backup came
 * from; a leader whose login was removed since the backup is removed again.
 */
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

// Parents before children. Deletes run in the reverse order.
const ORDER = ["settings", "accounts", "scouts", "adults", "events", "event_parts", "registrations", "payments", "adult_signups", "adult_signup_parts", "advancements", "camps", "camp_scouts", "camp_periods", "camp_badges", "camp_offerings", "camp_picks", "fee_seasons", "fee_scouts"];

const file = process.argv[2];
if (!file) {
  console.error("Usage: node scripts/restore-backup.mjs <backup.json> > restore.sql");
  process.exit(1);
}
const backup = JSON.parse(readFileSync(file, "utf8"));
if (!backup || typeof backup !== "object" || !backup.tables || typeof backup.tables !== "object") {
  console.error("That file isn't a Troop 61 backup (no \"tables\").");
  process.exit(1);
}
const unknown = Object.keys(backup.tables).filter((t) => !ORDER.includes(t));
if (unknown.length) {
  console.error(`The backup has tables this script doesn't know: ${unknown.join(", ")}. Add them to ORDER first.`);
  process.exit(1);
}
for (const [t, rows] of Object.entries(backup.tables)) {
  if (!Array.isArray(rows)) {
    console.error(`The backup's ${t} isn't a list of rows.`);
    process.exit(1);
  }
}
if (backup.counts) {
  for (const [t, rows] of Object.entries(backup.tables)) {
    if (backup.counts[t] !== rows.length) {
      console.error(`The backup is incomplete: ${t} should have ${backup.counts[t]} rows but has ${rows.length}. Use another backup.`);
      process.exit(1);
    }
  }
} else {
  console.error("Note: this backup is from before row counts were added, so it can't be checked for missing rows.");
}
const tables = ORDER.filter((t) => backup.tables[t]);
const ident = (s) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw new Error(`Unexpected column name: ${s}`);
  return `"${s}"`;
};

const out = [];
out.push(`-- Restore of the Troop 61 trips backup taken ${String(backup.exported_at ?? "?").replace(/[^0-9TZ:.\-]/g, "")}`);
out.push("begin;");
out.push("-- Old rows go back exactly as they were: skip the guard, limit and log triggers while loading.");
out.push("set local session_replication_role = replica;");
for (const t of [...ORDER].reverse()) out.push(`delete from public.${ident(t)};`);
for (const t of tables) {
  const rows = backup.tables[t];
  if (rows.length === 0) continue;
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))].map(ident).join(", ");
  const json = JSON.stringify(rows);
  let tag;
  do tag = `r${randomBytes(6).toString("hex")}`; while (json.includes(tag));
  out.push(`insert into public.${ident(t)} (${cols}) select ${cols} from json_populate_recordset(null::public.${ident(t)}, $${tag}$${json}$${tag}$);`);
}
out.push("set local session_replication_role = origin;");
out.push(`-- A leader whose login was deleted after the backup: remove them again (this also clears their links).
do $gone$
declare n int;
begin
  delete from public.accounts a where not exists (select 1 from auth.users u where u.id = a.id);
  get diagnostics n = row_count;
  if n > 0 then raise notice '% leader account(s) were left out because their login no longer exists.', n; end if;
end $gone$;`);
out.push(`-- Check every link between tables, since the triggers that normally check them were off.
do $check$
declare
  c record;
  bad bigint;
  problems text := '';
begin
  for c in
    select con.conname, con.conrelid::regclass as child, con.confrelid::regclass as parent,
      (select string_agg(format('ch.%I = pa.%I', a.attname, b.attname), ' and ')
         from unnest(con.conkey, con.confkey) as k(ck, pk)
         join pg_attribute a on a.attrelid = con.conrelid and a.attnum = k.ck
         join pg_attribute b on b.attrelid = con.confrelid and b.attnum = k.pk) as joins,
      (select string_agg(format('ch.%I is not null', a.attname), ' and ')
         from unnest(con.conkey) as k(ck)
         join pg_attribute a on a.attrelid = con.conrelid and a.attnum = k.ck) as present
    from pg_constraint con
    where con.contype = 'f' and con.connamespace = 'public'::regnamespace
  loop
    execute format('select count(*) from %s ch where %s and not exists (select 1 from %s pa where %s)', c.child, c.present, c.parent, c.joins) into bad;
    if bad > 0 then problems := problems || format('%s: %s row(s) in %s point to missing %s; ', c.conname, bad, c.child, c.parent); end if;
  end loop;
  if problems <> '' then
    raise exception 'Restore stopped, nothing was changed. %', problems;
  end if;
end $check$;`);
out.push("commit;");
out.push(`select ${ORDER.map((t) => `(select count(*) from public.${ident(t)}) as ${ident(t)}`).join(", ")};`);
process.stdout.write(out.join("\n") + "\n");
