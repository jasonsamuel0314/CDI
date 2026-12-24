import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { CellValue, DraftBadge, ScheduleDraft } from "./camp";

/** What Claude returns after reading a camp's merit badge schedule. */
const ReadSchedule = z.object({
  periods: z.array(z.object({ label: z.string().describe('The class period, e.g. "9:00–9:50 AM"') })),
  badges: z.array(
    z.object({
      name: z.string().describe("Merit badge or class name, without symbols or age notes"),
      prerequisites: z.boolean().describe("Marked as having prerequisites (often with * or ★)"),
      min_age: z.number().int().nullable().describe('Minimum age if shown, e.g. 13 for "Age 13+"'),
      fee_dollars: z.number().nullable().describe("Extra supply fee in dollars if shown"),
      note: z.string().nullable().describe('Short note such as "Weeks 1–3 only"'),
      cells: z
        .array(z.enum(["none", "all", "all2", "mon_tue", "wed_thu", "both_halves"]))
        .describe("One value per period, in the same order as periods"),
      unsure: z.boolean().describe("True if this row was hard to read and a person should double-check it"),
    }),
  ),
  skipped: z.array(z.string()).describe("Rows left out because they aren't badges you sign up for, e.g. Open Swim"),
});

const PROMPT = `This PDF is a Scouts BSA summer camp's merit badge schedule. Read it into the structured format.

- periods: the class periods (time slots) in time order, as they appear in the column headers.
- badges: one entry per merit badge or sign-up class. For each period, set its cell:
  - "none": not taught then
  - "all": taught then, all week
  - "all2": a two-period class that starts in this period and also uses the next one (set the next period to "none")
  - "mon_tue" or "wed_thu": taught then on those days only
  - "both_halves": taught then as two half-week sessions (e.g. "Mon/Tues or Wed/Thurs")
- Leave out open activities nobody signs up for (open swim, open boating, instructional swim) and list them in skipped.
- If a row is hard to read, still include your best reading and set unsure to true.
- Only include what the PDF shows. Do not guess fees or ages that aren't written.`;

export type ReadResult = { ok: true; draft: ScheduleDraft; skipped: string[] } | { ok: false; error: string };

const toCell = (c: string): CellValue => (c === "none" ? "" : (c as CellValue));

/** Turn Claude's answer into the editor's grid, keeping sizes and values in bounds. */
export function draftFromRead(read: z.infer<typeof ReadSchedule>): ScheduleDraft {
  const periods = read.periods.slice(0, 12).map((p) => p.label.trim().slice(0, 40) || "Period");
  const seen = new Set<string>();
  const badges: DraftBadge[] = [];
  for (const b of read.badges.slice(0, 200)) {
    const name = b.name.replace(/[*★]/g, "").trim().slice(0, 80);
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    const cells = periods.map((_, i) => toCell(b.cells[i] ?? "none"));
    // A two-period class can't start in the last period.
    if (cells[cells.length - 1] === "all2") cells[cells.length - 1] = "all";
    // The period after a two-period class is its second half, so it holds nothing else.
    for (let i = 0; i < cells.length - 1; i++) if (cells[i] === "all2") cells[i + 1] = "";
    const age = b.min_age && b.min_age >= 5 && b.min_age <= 21 ? b.min_age : null;
    const fee = b.fee_dollars && b.fee_dollars > 0 && b.fee_dollars <= 1000 ? Math.round(b.fee_dollars * 100) : 0;
    badges.push({ key: `r${badges.length}`, name, prereq: b.prerequisites, min_age: age, fee_cents: fee, note: (b.note ?? "").trim().slice(0, 120), cells, unsure: b.unsure });
  }
  return { periods, badges };
}

/**
 * Ask Claude to read a schedule PDF. The PDF is sent once and not stored anywhere.
 * Needs ANTHROPIC_API_KEY; without it the leader types the schedule in by hand.
 */
export async function readSchedulePdf(pdf: Buffer): Promise<ReadResult> {
  if (!process.env.ANTHROPIC_API_KEY) {
    return { ok: false, error: "Reading PDFs isn't set up yet (no Anthropic key). You can type the schedule in below." };
  }
  const client = new Anthropic({ timeout: 240_000, maxRetries: 1 });
  try {
    const response = await client.beta.messages.parse({
      model: "claude-opus-5-6",
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: betaZodOutputFormat(ReadSchedule) },
      messages: [
        {
          role: "user",
          content: [
            { type: "document", source: { type: "base64", media_type: "application/pdf", data: pdf.toString("base64") } },
            { type: "text", text: PROMPT },
          ],
        },
      ],
    });
    if (response.stop_reason !== "end_turn" || !response.parsed_output) {
      console.error("Schedule read stopped:", response.stop_reason);
      return { ok: false, error: "Claude couldn't read that schedule. Check it's the right PDF, or type the schedule in below." };
    }
    const draft = draftFromRead(response.parsed_output);
    if (!draft.periods.length || !draft.badges.length) {
      return { ok: false, error: "No class periods or badges were found in that PDF. You can type the schedule in below." };
    }
    return { ok: true, draft, skipped: response.parsed_output.skipped.slice(0, 30).map((s) => s.slice(0, 60)) };
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) {
      console.error("Schedule read: the Anthropic key was rejected");
      return { ok: false, error: "The Anthropic key in Vercel was rejected. Check it, or type the schedule in below." };
    }
    if (err instanceof Anthropic.RateLimitError) {
      return { ok: false, error: "Claude is busy right now. Try again in a minute, or type the schedule in below." };
    }
    if (err instanceof Anthropic.APIError) {
      console.error("Schedule read failed:", err.status, err.message);
    } else {
      console.error("Schedule read failed:", err instanceof Error ? err.message : err);
    }
    return { ok: false, error: "Reading the PDF didn't work. Try again, or type the schedule in below." };
  }
}
