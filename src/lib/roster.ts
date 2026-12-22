/** Parsing for scout lists: a Scoutbook "Unit Roster" CSV export, or plain "First, Last, Patrol" lines. */

export type RosterScout = { first_name: string; last_name: string; patrol: string | null; member_id: string | null };

/** Minimal RFC 4180 CSV parser: quoted fields, "" escapes, CRLF or LF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((c) => c.trim()));
}

const SUFFIX = /^(jr|sr|ii|iii|iv|v)\.?$/i;

/**
 * "Matthew (Matt) G" → first "Matt", last "G". "Mary Kate Smith" → "Mary Kate", "Smith".
 * "Ralph (Ralph) O Heavner Jr." → "Ralph", "Heavner Jr." (single-letter middle initials are dropped).
 */
export function splitName(name: string): { first_name: string; last_name: string } | null {
  const nick = name.match(/\(([^)]*)\)/)?.[1]?.trim();
  const tokens = name.replace(/\([^)]*\)/g, " ").trim().split(/\s+/).filter(Boolean);
  if (tokens.length < 2) return null;
  let last_name = tokens.pop()!;
  if (SUFFIX.test(last_name) && tokens.length >= 2) last_name = `${tokens.pop()} ${last_name}`;
  const middle = tokens.length > 1 ? tokens.filter((t, i) => i === 0 || !/^[A-Za-z]\.?$/.test(t)) : tokens;
  const first_name = nick || middle.join(" ");
  return { first_name, last_name };
}

const clean = (s: string, max: number) => s.replace(/\s+/g, " ").trim().slice(0, max);

const isSectionHeader = (cell: string) => !cell.includes(":") && /^\w+ members$/i.test(cell);

/** Rows of one "… Members" section of a Scoutbook roster export, as header-name → value maps. */
function section(rows: string[][], title: RegExp): Record<string, string>[] | null {
  const start = rows.findIndex((r) => title.test(r[0] ?? ""));
  if (start < 0) return null;
  const out: Record<string, string>[] = [];
  let header: string[] | null = null;
  for (const r of rows.slice(start + 1)) {
    const first = r[0] ?? "";
    if (isSectionHeader(first)) break;
    if (r.some((c) => /^(name|first ?name)$/i.test(c))) {
      header = r.map((c) => c.toLowerCase().replace(/[^a-z]/g, ""));
      continue;
    }
    if (!header || !/^\d+$/.test(first)) continue;
    const row: Record<string, string> = {};
    header.forEach((h, i) => { if (h) row[h] = r[i] ?? ""; });
    out.push(row);
  }
  return out;
}

function nameOf(row: Record<string, string>): { first_name: string; last_name: string } | null {
  if (row.firstname && row.lastname) {
    const nick = row.nickname?.trim();
    const suffix = row.suffix?.trim();
    return { first_name: nick || row.firstname.trim(), last_name: suffix ? `${row.lastname.trim()} ${suffix}` : row.lastname.trim() };
  }
  return row.name ? splitName(row.name) : null;
}

const memberId = (row: Record<string, string>) => {
  const id = (row.memberid ?? row.bsamemberid ?? row.memberno ?? "").replace(/\D/g, "");
  return /^\d{5,12}$/.test(id) ? id : null;
};

/**
 * Reads the "Youth Members" part of a Scoutbook roster export. Returns null when the text isn't one.
 * Works with the Lite report ("Name" column, last initial only) and with reports that have
 * "First Name" / "Last Name" columns.
 */
/**
 * A plain table with First Name and Last Name columns (a full roster or "Scouts" export),
 * no "Youth Members" heading. Adult rows are skipped when a member-type column says so.
 */
function plainTable(rows: string[][], wantAdults = false): Record<string, string>[] | null {
  const key = (c: string) => c.toLowerCase().replace(/[^a-z]/g, "");
  const at = rows.findIndex((r) => r.some((c) => key(c) === "firstname") && r.some((c) => key(c) === "lastname"));
  if (at < 0) return null;
  const header = rows[at].map(key);
  // An adults export (it has a Position column and no school grade or patrol) is not a scout list.
  const adultTable = header.includes("position") && !header.some((h) => h === "schoolgrade" || h.includes("patrol"));
  if (adultTable !== wantAdults) return null;
  const out: Record<string, string>[] = [];
  for (const r of rows.slice(at + 1)) {
    const row: Record<string, string> = {};
    header.forEach((h, i) => { if (h && !(h in row)) row[h] = r[i] ?? ""; });
    if (!row.firstname?.trim() || !row.lastname?.trim()) continue;
    const type = row.membertype ?? row.type ?? row.youthadult ?? "";
    if (!wantAdults && /adult|leader/i.test(type)) continue;
    out.push(row);
  }
  return out;
}

export function parseScoutbookRoster(text: string): RosterScout[] | null {
  const table = parseCsv(text);
  const rows = section(table, /^youth members$/i) ?? plainTable(table);
  if (!rows) return null;
  const out: RosterScout[] = [];
  for (const row of rows) {
    const name = nameOf(row);
    if (!name) continue;
    const patrolKey = Object.keys(row).find((k) => k.includes("patrol"));
    const sub = (row.subunit ?? row.patrol ?? (patrolKey ? row[patrolKey] : "") ?? "").replace(/^patrol:\s*/i, "").trim();
    out.push({
      first_name: clean(name.first_name, 60),
      last_name: clean(name.last_name, 60),
      patrol: sub && !/^no sub\s*unit$/i.test(sub) ? clean(sub, 40) : null,
      member_id: memberId(row),
    });
  }
  // A single troop-wide "patrol" (e.g. "Troop 61 Scouts") tells parents nothing, so drop it.
  if (new Set(out.map((s) => s.patrol).filter(Boolean)).size === 1) out.forEach((s) => (s.patrol = null));
  return out;
}

export type RosterAdult = {
  member_id: string; first_name: string; last_name: string; positions: string | null; phone: string | null; email: string | null;
  /** Scoutbook cut the position text short, so the list may be incomplete. Not a database column. */
  positionsCut?: boolean;
};

/** Adults from the "Leader Members" (or "Adult Members") part. Addresses are never read. */
export function parseScoutbookAdults(text: string): RosterAdult[] | null {
  const table = parseCsv(text);
  const rows = section(table, /^(leader|adult) members$/i) ?? plainTable(table, true);
  if (!rows) return null;
  // Scoutbook repeats an adult once per position. Merge them by member ID.
  const byId = new Map<string, RosterAdult>();
  for (const row of rows) {
    const name = nameOf(row);
    const id = memberId(row);
    if (!name || !id) continue;
    const email = (row.email ?? "").trim().toLowerCase();
    const rawPos = row.unitpos ?? row.position ?? row.positions ?? "";
    const found = positionsOf(rawPos);
    const cut = isCut(rawPos);
    const prev = byId.get(id);
    if (prev) {
      const all = [...new Set([...(prev.positions ? prev.positions.split(", ") : []), ...found])];
      prev.positions = clean(all.join(", "), 200) || null;
      prev.phone ??= clean(row.phone ?? "", 40) || null;
      prev.positionsCut ||= cut;
      continue;
    }
    byId.set(id, {
      member_id: id,
      first_name: clean(name.first_name, 60),
      last_name: clean(name.last_name, 60),
      positions: clean(found.join(", "), 200) || null,
      phone: clean(row.phone ?? "", 40) || null,
      email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email.slice(0, 200) : null,
      positionsCut: cut,
    });
  }
  // Parents are not leaders: keep only adults with a real position.
  return [...byId.values()].filter((a) => a.positions);
}

/** True when the file is an adults-only export (no scouts in it). */
export function isAdultsExport(text: string): boolean {
  const table = parseCsv(text);
  return !section(table, /^youth members$/i) && plainTable(table, true) !== null;
}

/**
 * "Scoutmaster. Key 3 Delega" → ["Scoutmaster"]: Scoutbook cuts the position list at 25
 * characters, so a cut-off last piece is dropped. "Parent" is not a leader position.
 */
const isCut = (raw: string) => raw.trim().length === 25 && /[.;,]\s/.test(raw);

function positionsOf(raw: string): string[] {
  const parts = raw.split(/[.;,]\s+|\s*\n\s*/).map((p) => p.replace(/\.$/, "").trim()).filter(Boolean);
  if (isCut(raw)) parts.pop();
  return parts.filter((p) => !/^parent$/i.test(p));
}

/** Plain lines: "First, Last, Patrol" (commas or tabs). Skips a header row. */
export function parseSimpleList(text: string): RosterScout[] {
  const out: RosterScout[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const cells = raw.split(/\t|,/).map((c) => c.trim().replace(/^"|"$/g, ""));
    if (cells.length < 2 || !cells[0] || !cells[1]) continue;
    if (/^first/i.test(cells[0]) || /^last/i.test(cells[0])) continue;
    out.push({ first_name: clean(cells[0], 60), last_name: clean(cells[1], 60), patrol: cells[2] ? clean(cells[2], 40) : null, member_id: null });
  }
  return out;
}
