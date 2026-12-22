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

/** "Matthew (Matt) G" → first "Matt", last "G". "Mary Kate Smith" → first "Mary Kate", last "Smith". */
export function splitName(name: string): { first_name: string; last_name: string } | null {
  const nick = name.match(/\(([^)]*)\)/)?.[1]?.trim();
  const tokens = name.replace(/\([^)]*\)/g, " ").trim().split(/\s+/).filter(Boolean);
  if (tokens.length < 2) return null;
  const last_name = tokens.pop()!;
  const first_name = nick || tokens.join(" ");
  return { first_name, last_name };
}

const clean = (s: string, max: number) => s.replace(/\s+/g, " ").trim().slice(0, max);

/**
 * Reads the "Youth Members" part of a Scoutbook roster export. Returns null when the text isn't one.
 * Never reads the "Leader Members" part, which holds adults' addresses, phones and emails.
 */
export function parseScoutbookRoster(text: string): RosterScout[] | null {
  const rows = parseCsv(text);
  const start = rows.findIndex((r) => /^youth members$/i.test(r[0] ?? ""));
  if (start < 0) return null;
  const out: RosterScout[] = [];
  let cols: { name: number; id: number; sub: number } | null = null;
  for (const r of rows.slice(start + 1)) {
    const first = r[0] ?? "";
    if (!first.includes(":") && /^\w+ members$/i.test(first)) break; // "Leader Members" (not "Patrol: New Members")
    const nameAt = r.findIndex((c) => /^name$/i.test(c));
    if (nameAt >= 0) {
      cols = { name: nameAt, id: r.findIndex((c) => /^member\s*id$/i.test(c)), sub: r.findIndex((c) => /^sub\s*unit$/i.test(c)) };
      continue;
    }
    if (!cols || !/^\d+$/.test(first)) continue;
    const name = splitName(r[cols.name] ?? "");
    if (!name) continue;
    const id = cols.id >= 0 ? (r[cols.id] ?? "").replace(/\D/g, "") : "";
    const sub = cols.sub >= 0 ? (r[cols.sub] ?? "").replace(/^patrol:\s*/i, "").trim() : "";
    out.push({
      first_name: clean(name.first_name, 60),
      last_name: clean(name.last_name, 60),
      patrol: sub && !/^no sub\s*unit$/i.test(sub) ? clean(sub, 40) : null,
      member_id: /^\d{5,12}$/.test(id) ? id : null,
    });
  }
  // A single troop-wide "patrol" (e.g. "Troop 61 Scouts") tells parents nothing, so drop it.
  if (new Set(out.map((s) => s.patrol).filter(Boolean)).size === 1) out.forEach((s) => (s.patrol = null));
  return out;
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
