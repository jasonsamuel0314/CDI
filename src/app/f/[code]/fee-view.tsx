"use client";

import { useMemo, useState, useTransition } from "react";
import { AlertTriangle, Check, Circle, Hourglass, Landmark, Search, Smartphone } from "lucide-react";
import { TopBar, UnitFooter, Card, SolidCard, btn, field, labelCls, ErrorNote } from "@/components/ui";
import { METHOD_LABEL, daysUntil, longDate, money, shortDate, venmoLink } from "@/lib/format";
import { Confetti, CopyRow, Sheet } from "@/app/e/[code]/event-view";
import { feeStatus, reportFee, type ParentFeeStatus } from "./actions";

export type PublicFee = {
  state: "open" | "closed";
  name: string;
  amount_cents: number;
  due_on: string;
  venmo_username: string;
  zelle_contact: string;
  troop_name: string;
  troop_place: string;
  scouts: { id: string; display_name: string; patrol: string | null }[];
};

type Screen = "home" | "pick" | "status" | "pay" | "method" | "done";
type Method = "venmo" | "zelle" | "cash" | "check";

export function FeeView({ code, fee }: { code: string; fee: PublicFee }) {
  const [screen, setScreen] = useState<Screen>("home");
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [query, setQuery] = useState("");
  const [statuses, setStatuses] = useState<ParentFeeStatus[]>([]);
  const [method, setMethod] = useState<Method | null>(null);
  const [note, setNote] = useState("");
  const [showZelle, setShowZelle] = useState(false);
  const [paidVia, setPaidVia] = useState<"venmo" | "zelle" | null>(null);
  const [reported, setReported] = useState<{ count: number; amountCents: number } | null>(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [pending, startTransition] = useTransition();

  const days = daysUntil(fee.due_on);
  const nameOf = (id: string) => fee.scouts.find((s) => s.id === id)?.display_name ?? "Scout";
  const chosen = fee.scouts.filter((s) => selected[s.id]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? fee.scouts.filter((s) => s.display_name.toLowerCase().includes(q)) : fee.scouts;
  }, [query, fee.scouts]);
  const toPay = statuses.filter((s) => s.state === "due" || s.state === "overdue");
  const total = toPay.reduce((n, s) => n + s.amount_cents, 0);
  const payNames = toPay.map((s) => nameOf(s.id));
  const payNote = `${fee.name} – ${payNames.join(", ") || "scout name"}`;

  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(""), 2800);
  };
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      flash("Copied");
    } catch {
      flash("Press and hold to copy");
    }
  }

  function check() {
    setError("");
    startTransition(async () => {
      const res = await feeStatus({ code, scoutIds: chosen.map((s) => s.id) });
      if (!res.ok) return setError(res.error);
      setStatuses(res.statuses);
      setPaidVia(null);
      setShowZelle(false);
      setScreen("status");
    });
  }

  function submitReport(m: Method | null = method) {
    if (!m) return;
    setMethod(m);
    setError("");
    startTransition(async () => {
      const res = await reportFee({ code, scoutIds: toPay.map((s) => s.id), method: m, note });
      if (!res.ok) return setError(res.error);
      if (res.count === 0) return setError("There's nothing left to pay for these scouts.");
      setReported({ count: res.count, amountCents: res.amountCents });
      setScreen("done");
    });
  }

  function restart() {
    setScreen("home");
    setSelected({});
    setStatuses([]);
    setMethod(null);
    setNote("");
    setReported(null);
    setError("");
  }

  return (
    <>
      <TopBar
        subtitle={fee.troop_place}
        right={screen === "pick" || screen === "status" ? (
          <button type="button" onClick={() => { setScreen(screen === "status" ? "pick" : "home"); setError(""); }} className={btn.secondary}>Back</button>
        ) : null}
      />
      {toast ? (
        <div role="status" className="anim-fade-up fixed left-1/2 top-24 z-50 w-[min(92vw,420px)] -translate-x-1/2 rounded-full bg-night/85 px-4 py-3 text-center text-[15px] font-semibold text-white shadow-lg">{toast}</div>
      ) : null}

      {screen === "home" ? (
        <main className="anim-fade-up mx-auto flex max-w-[560px] flex-col gap-4 px-5 pb-40 pt-5">
          <section className="relative overflow-hidden rounded-3xl bg-sa-blue px-5 pb-6 pt-5 text-white shadow-[0_12px_36px_rgba(0,63,135,.28)]">
            <div className="relative flex flex-col gap-3">
              <span className="self-start rounded-full border border-white/30 bg-white/15 px-3 py-1.5 text-[14px] font-semibold">Troop fee</span>
              <h1 className="m-0 text-[31px] font-extrabold leading-[1.1] tracking-tight">{fee.name}</h1>
              <p className="m-0 text-[17px] text-[#DCE6F3]">Every scout pays it once a season. It covers the troop&apos;s costs through the year.</p>
            </div>
          </section>
          <div className="grid grid-cols-2 gap-3">
            <SolidCard className="px-4 py-3.5">
              <div className="text-[14px] font-medium text-sa-gray">Fee</div>
              <div className="text-[28px] font-extrabold tabular-nums text-sa-blue">{money(fee.amount_cents)}</div>
              <div className="text-[14px] text-sa-gray">per scout</div>
            </SolidCard>
            <SolidCard className={`px-4 py-3.5 ${days <= 7 ? "ring-2 ring-sa-red" : ""}`}>
              <div className="text-[14px] font-medium text-sa-gray">Due by</div>
              <div className="text-[28px] font-extrabold">{shortDate(fee.due_on)}</div>
              <div className="text-[14px] text-sa-gray">{days < 0 ? "Past due" : days === 0 ? "Today" : `${days} day${days === 1 ? "" : "s"} left`}</div>
            </SolidCard>
          </div>
          <Card className="p-4 text-[16px] leading-relaxed">
            Tap <b>Check or pay</b>, pick your scout, and you&apos;ll see whether they&apos;re paid. If not, you can pay {fee.venmo_username ? "by Venmo" : ""}{fee.venmo_username && fee.zelle_contact ? " or " : ""}{fee.zelle_contact ? "by Zelle" : ""} right here, or tell us you paid by cash or check.
          </Card>
          <Card className="p-4 text-[15px] leading-relaxed text-sa-gray">If the fee is hard for your family this year, message a leader through Scoutbook. We&apos;ll work it out privately.</Card>
          <UnitFooter />
          <div className="glass no-print fixed inset-x-0 bottom-0 z-20 rounded-t-3xl border-x-0 border-b-0 px-5 pb-[calc(20px+env(safe-area-inset-bottom))] pt-3.5">
            <div className="mx-auto max-w-[560px]">
              <button type="button" onClick={() => setScreen("pick")} className={btn.cta + " w-full"}>Check or pay</button>
            </div>
          </div>
        </main>
      ) : null}

      {screen === "pick" ? (
        <main className="anim-fade-up mx-auto flex max-w-[560px] flex-col gap-3.5 px-5 pb-40 pt-5">
          <div>
            <h2 className="m-0 text-[28px] font-extrabold tracking-tight">Who&apos;s your scout?</h2>
            <p className="mt-1 text-[16px] text-sa-gray">Pick one, or brothers and sisters together.</p>
          </div>
          <label className="flex h-[52px] items-center gap-2.5 rounded-[14px] border border-line bg-surface px-3.5">
            <Search size={20} className="text-sa-gray" aria-hidden />
            <span className="sr-only">Search scouts</span>
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name" className="min-w-0 flex-1 bg-transparent text-[17px] outline-none" />
          </label>
          <Card className="overflow-hidden">
            {filtered.map((s) => {
              const on = !!selected[s.id];
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setSelected((cur) => (cur[s.id] || chosen.length < 6 ? { ...cur, [s.id]: !cur[s.id] } : cur))}
                  className={`flex min-h-[60px] w-full items-center gap-3.5 border-b border-sa-blue/10 px-4 py-3 text-left transition-colors last:border-b-0 ${on ? "bg-sa-blue/[.07]" : ""}`}
                >
                  <span className="flex flex-1 flex-col">
                    <span className="text-[17px] font-semibold">{s.display_name}</span>
                    {s.patrol ? <span className="text-[14px] text-sa-gray">{s.patrol} Patrol</span> : null}
                  </span>
                  <span className={`flex h-7 w-7 items-center justify-center rounded-full border-2 transition ${on ? "border-sa-blue bg-sa-blue text-white" : "border-sa-pale"}`}>
                    {on ? <Check size={16} strokeWidth={3} aria-hidden /> : null}
                  </span>
                </button>
              );
            })}
            {filtered.length === 0 ? <p className="m-0 px-4 py-5 text-[16px] text-sa-gray">No scouts match that search. If your scout isn&apos;t listed, message a leader through Scoutbook.</p> : null}
          </Card>
          <ErrorNote>{error}</ErrorNote>
          <div className="glass fixed inset-x-0 bottom-0 z-20 rounded-t-3xl border-x-0 border-b-0 px-5 pb-[calc(20px+env(safe-area-inset-bottom))] pt-3.5">
            <div className="mx-auto max-w-[560px]">
              <button type="button" disabled={chosen.length === 0 || pending} onClick={check} className={btn.cta + " w-full"}>
                {pending ? "Checking…" : chosen.length === 0 ? "Tap a name to choose" : "Check"}
              </button>
            </div>
          </div>
        </main>
      ) : null}

      {screen === "status" || screen === "pay" || screen === "method" ? (
        <main className="anim-fade-up mx-auto flex max-w-[560px] flex-col gap-3.5 px-5 pb-40 pt-5">
          <h2 className="m-0 text-[28px] font-extrabold tracking-tight">{fee.name}</h2>
          <Card className="overflow-hidden">
            {statuses.map((s) => (
              <div key={s.id} className="flex min-h-[60px] items-center gap-3 border-b border-sa-blue/10 px-4 py-3 last:border-b-0">
                <span className="min-w-0 flex-1 text-[17px] font-semibold">{nameOf(s.id)}</span>
                <ParentBadge s={s} dueOn={fee.due_on} />
              </div>
            ))}
          </Card>
          {toPay.length ? (
            <p className="m-0 text-[16px]">Amount due: <strong className="tabular-nums text-sa-blue">{money(total)}</strong></p>
          ) : (
            <p className="m-0 text-[16px] text-sa-gray">Nothing to pay right now. Thank you!</p>
          )}
          {statuses.some((s) => s.state === "reported") ? (
            <p className="m-0 text-[15px] text-sa-gray">“Reported” changes to <strong className="text-ok">Paid ✓</strong> once a leader checks the troop account.</p>
          ) : null}
          <div className="glass fixed inset-x-0 bottom-0 z-20 rounded-t-3xl border-x-0 border-b-0 px-5 pb-[calc(20px+env(safe-area-inset-bottom))] pt-3.5">
            <div className="mx-auto flex max-w-[560px] flex-col gap-2">
              {toPay.length ? (
                <button type="button" onClick={() => setScreen("pay")} className={btn.cta + " w-full"}>Pay {money(total)}</button>
              ) : (
                <button type="button" onClick={restart} className={btn.primary + " w-full"}>Done</button>
              )}
            </div>
          </div>
        </main>
      ) : null}

      {screen === "pay" || screen === "method" ? (
        <div aria-hidden onClick={() => setScreen("status")} className="anim-fade-in fixed inset-0 z-30 bg-[rgba(10,26,51,.32)] backdrop-blur-[6px]" />
      ) : null}

      {screen === "pay" ? (
        <Sheet label="Pay the troop fee">
          <div>
            <div className="text-[22px] font-extrabold">Pay {money(total)}</div>
            <div className="text-[15px] text-sa-gray">{payNames.join(", ")}</div>
          </div>
          {fee.venmo_username ? (
            <a href={venmoLink(fee.venmo_username, total, payNote)} target="_blank" rel="noopener noreferrer" onClick={() => setPaidVia("venmo")} className={btn.cta + " w-full gap-2"}>
              <Smartphone size={22} aria-hidden /> Pay {money(total)} with Venmo
            </a>
          ) : null}
          {fee.zelle_contact ? (
            <button type="button" aria-expanded={showZelle} onClick={() => { const o = !showZelle; setShowZelle(o); setPaidVia(o ? "zelle" : null); }} className={btn.secondary + " w-full gap-2"}>
              <Landmark size={20} aria-hidden /> Pay with Zelle
            </button>
          ) : null}
          {showZelle && fee.zelle_contact ? <CopyRow label="Send Zelle to" value={fee.zelle_contact} onCopy={copy} /> : null}
          <CopyRow label="Put this in the payment note" value={payNote} onCopy={copy} />
          <ErrorNote>{error}</ErrorNote>
          {paidVia ? (
            <>
              <button type="button" disabled={pending} onClick={() => submitReport(paidVia)} className={btn.primary}>
                {pending ? "Sending…" : `I paid with ${paidVia === "venmo" ? "Venmo" : "Zelle"}`}
              </button>
              <button type="button" onClick={() => { setMethod(null); setScreen("method"); }} className={btn.quiet}>I paid another way</button>
            </>
          ) : (
            <button type="button" onClick={() => { setMethod(null); setScreen("method"); }} className={btn.primary}>I&apos;ve paid</button>
          )}
          <button type="button" onClick={() => { setScreen("status"); flash("Come back to this link any time to pay."); }} className={btn.quiet}>I&apos;ll pay later</button>
        </Sheet>
      ) : null}

      {screen === "method" ? (
        <Sheet label="How did you pay?">
          <div>
            <div className="text-[22px] font-extrabold">How did you pay?</div>
            <div className="text-[15px] text-sa-gray">{payNames.join(", ")} · {money(total)}</div>
          </div>
          {(["venmo", "zelle", "cash", "check"] as Method[]).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={method === m}
              onClick={() => setMethod(m)}
              className={`flex h-[58px] items-center gap-3.5 rounded-2xl border-2 px-4 text-left text-[18px] font-semibold transition ${method === m ? "border-sa-blue bg-sa-blue/[.06]" : "border-line bg-surface"}`}
            >
              <span className={`flex h-6 w-6 items-center justify-center rounded-full border-2 ${method === m ? "border-sa-blue" : "border-line"}`}>
                <span className={`h-3 w-3 rounded-full ${method === m ? "bg-sa-blue" : ""}`} />
              </span>
              {METHOD_LABEL[m]}
            </button>
          ))}
          <label className={labelCls}>
            Note (optional)
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="e.g. check handed to Mr. Smith" className={field} />
          </label>
          <ErrorNote>{error}</ErrorNote>
          <button type="button" disabled={!method || pending} onClick={() => submitReport()} className={btn.primary}>
            {pending ? "Sending…" : method ? "Report payment" : "Choose a method"}
          </button>
        </Sheet>
      ) : null}

      {screen === "done" && reported && method ? (
        <main className="anim-fade-in relative mx-auto flex max-w-[520px] flex-col items-center gap-4 px-6 pb-10 pt-12 text-center">
          <Confetti />
          <span className="anim-pop flex h-24 w-24 items-center justify-center rounded-full bg-ok text-white shadow-[0_14px_36px_rgba(30,123,69,.35)]">
            <Check size={52} strokeWidth={2.6} aria-hidden />
          </span>
          <h2 className="m-0 text-[30px] font-extrabold tracking-tight">Thanks! Payment reported</h2>
          <Card className="w-full p-4 text-left">
            <dl className="m-0 flex flex-col gap-2.5 text-[17px]">
              <div className="flex justify-between gap-3"><dt className="text-sa-gray">Scout{reported.count === 1 ? "" : "s"}</dt><dd className="m-0 text-right font-bold">{payNames.join(", ")}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-sa-gray">Amount</dt><dd className="m-0 font-bold tabular-nums">{money(reported.amountCents)}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-sa-gray">Paid with</dt><dd className="m-0 font-bold">{METHOD_LABEL[method]}</dd></div>
            </dl>
            <span className="mt-3 inline-flex items-center gap-2 rounded-full border border-pending-border bg-pending-bg px-3 py-2 text-[15px] font-semibold text-pending">
              <Hourglass size={16} aria-hidden /> Reported — a leader will confirm
            </span>
          </Card>
          <p className="m-0 text-[16px] leading-relaxed text-sa-gray">It changes to <strong className="text-ok">Paid ✓</strong> once a leader checks the troop&apos;s {METHOD_LABEL[method]} account. Due by {longDate(fee.due_on)}.</p>
          <button type="button" onClick={restart} className={btn.primary + " mt-2 w-full"}>Done</button>
        </main>
      ) : null}
    </>
  );
}

function ParentBadge({ s, dueOn }: { s: ParentFeeStatus; dueOn: string }) {
  const base = "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[14px] font-semibold";
  if (s.state === "paid") return <span className={`${base} border-ok-border bg-ok-bg text-ok`}><Check size={15} strokeWidth={2.6} aria-hidden /> Paid</span>;
  if (s.state === "reported") return <span className={`${base} border-pending-border bg-pending-bg text-pending`}><Hourglass size={15} aria-hidden /> Reported</span>;
  if (s.state === "none") return <span className={`${base} border-ok-border bg-ok-bg text-ok`}>Nothing to pay</span>;
  if (s.state === "overdue") return <span className={`${base} border-sa-red/30 bg-surface text-sa-red`}><AlertTriangle size={15} aria-hidden /> Overdue · {money(s.amount_cents)}</span>;
  return <span className={`${base} border-line bg-surface text-sa-gray`}><Circle size={14} aria-hidden /> Not paid · due {shortDate(dueOn)}</span>;
}
