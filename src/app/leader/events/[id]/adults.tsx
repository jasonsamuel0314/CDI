"use client";

import { useState, useTransition } from "react";
import { AlertTriangle, Check, Phone } from "lucide-react";
import { saveMyParts } from "@/app/leader/actions";
import { Card, ErrorNote, btn } from "@/components/ui";

type Part = { id: string; label: string };
type Adult = { accountId: string; name: string; phone: string | null; partIds: string[] };

export function Adults({ eventId, parts, adults, meId }: { eventId: string; parts: Part[]; adults: Adult[]; meId: string }) {
  const mine = adults.find((a) => a.accountId === meId);
  const [picked, setPicked] = useState<Set<string>>(new Set(mine?.partIds ?? []));
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const all = parts.length > 0 && parts.every((p) => picked.has(p.id));
  const dirty = JSON.stringify([...picked].sort()) !== JSON.stringify([...(mine?.partIds ?? [])].sort());

  const toggle = (id: string) => {
    setSaved(false);
    setPicked((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  };
  const save = () =>
    start(async () => {
      setError("");
      const res = await saveMyParts(eventId, [...picked]);
      if (!res.ok) setError(res.error);
      else setSaved(true);
    });

  return (
    <div className="flex flex-col gap-3">
      <Card className="flex flex-col gap-3 p-4">
        <div>
          <div className="text-[18px] font-bold">Are you going?</div>
          <div className="text-[15px] text-sa-gray">Tap the parts of the trip you can be there for.</div>
        </div>
        {parts.length > 1 ? (
          <button type="button" aria-pressed={all} onClick={() => { setSaved(false); setPicked(all ? new Set() : new Set(parts.map((p) => p.id))); }}
            className={`h-12 rounded-2xl border-2 text-[17px] font-semibold transition ${all ? "border-sa-blue bg-sa-blue text-white" : "border-line bg-surface text-sa-blue"}`}>
            {all ? "✓ The whole trip" : "The whole trip"}
          </button>
        ) : null}
        <div className="grid grid-cols-2 gap-2">
          {parts.map((p) => {
            const on = picked.has(p.id);
            return (
              <button key={p.id} type="button" aria-pressed={on} onClick={() => toggle(p.id)}
                className={`flex min-h-[54px] items-center gap-2 rounded-2xl border-2 px-3 text-left text-[16px] font-semibold transition ${on ? "border-sa-blue bg-sa-blue/[.07] text-sa-blue" : "border-line bg-surface"}`}>
                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 ${on ? "border-sa-blue bg-sa-blue text-white" : "border-line"}`}>
                  {on ? <Check size={16} strokeWidth={3} aria-hidden /> : null}
                </span>
                {p.label}
              </button>
            );
          })}
        </div>
        <ErrorNote>{error}</ErrorNote>
        <button type="button" disabled={pending || !dirty} onClick={save} className={btn.primary}>
          {pending ? "Saving…" : saved && !dirty ? "Saved ✓" : picked.size === 0 && mine ? "I'm not going" : "Save"}
        </button>
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b border-sa-blue/10 px-4 py-3 text-[16px] font-bold">Who&apos;s covering each part</div>
        {parts.map((p) => {
          const here = adults.filter((a) => a.partIds.includes(p.id));
          const short = here.length < 2;
          return (
            <div key={p.id} className="flex items-start gap-3 border-b border-sa-blue/10 px-4 py-3 last:border-b-0">
              <div className="min-w-0 flex-1">
                <div className="text-[16px] font-semibold">{p.label}</div>
                <div className="text-[15px] text-sa-gray">{here.length ? here.map((a) => a.name).join(", ") : "Nobody yet"}</div>
              </div>
              {short ? (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-pending-border bg-pending-bg px-2.5 py-1 text-[13px] font-semibold text-pending">
                  <AlertTriangle size={14} aria-hidden /> Need {2 - here.length} more
                </span>
              ) : (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-ok-border bg-ok-bg px-2.5 py-1 text-[13px] font-semibold text-ok">
                  <Check size={14} aria-hidden /> {here.length} adults
                </span>
              )}
            </div>
          );
        })}
      </Card>
      <p className="m-0 px-1 text-[14px] text-sa-gray">Two registered adults are needed at all times (two-deep leadership).</p>

      {adults.length ? (
        <Card className="overflow-hidden">
          {adults.map((a) => (
            <div key={a.accountId} className="flex items-center gap-3 border-b border-sa-blue/10 px-4 py-3 last:border-b-0">
              <div className="min-w-0 flex-1">
                <div className="text-[16px] font-semibold">{a.name}</div>
                <div className="text-[14px] text-sa-gray">
                  {a.partIds.length === parts.length ? "Whole trip" : parts.filter((p) => a.partIds.includes(p.id)).map((p) => p.label).join(" · ")}
                </div>
              </div>
              {a.phone ? (
                <a href={`tel:${a.phone.replace(/[^\d+]/g, "")}`} aria-label={`Call ${a.name}`} className="flex h-11 w-11 items-center justify-center rounded-full bg-sa-blue/10 text-sa-blue">
                  <Phone size={18} aria-hidden />
                </a>
              ) : null}
            </div>
          ))}
        </Card>
      ) : null}
    </div>
  );
}
