"use client";

import { useMemo, useState, useTransition } from "react";
import {
  Backpack, CalendarPlus, CalendarRange, Check, ChevronRight, Clock, Copy, Hourglass, Landmark,
  ExternalLink, MapPin, Search, Smartphone, User, Users,
} from "lucide-react";
import { TopBar, UnitFooter, Card, SolidCard, btn, field, labelCls, ErrorNote } from "@/components/ui";
import { daysUntil, midSentence, money, shortDate, troopToday, venmoLink, whenText, METHOD_LABEL } from "@/lib/format";
import { campPriceLines, campPriceNow, earlyOpen } from "@/lib/camp";
import { reportPayment, signUpScouts, tripLeaders } from "./actions";
import type { OpenEvent, PublicScout } from "./types";

type Screen = "event" | "pick" | "pay" | "method" | "done" | "later";
type Method = "venmo" | "zelle" | "cash" | "check";

const TYPE_LABEL: Record<string, string> = {
  campout: "Campout", hike: "Hike", paddling: "Paddling", service: "Service", camp: "Summer camp", other: "Event",
};

export function EventView({
  code, event, scouts, calendarHref,
}: { code: string; event: OpenEvent; scouts: PublicScout[]; calendarHref: string | null }) {
  const [screen, setScreen] = useState<Screen>("event");
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [notListed, setNotListed] = useState(false);
  const [typedName, setTypedName] = useState("");
  const [parentName, setParentName] = useState("");
  const [guests, setGuests] = useState(0);
  const [isLeader, setIsLeader] = useState(false);
  const [leaderId, setLeaderId] = useState("");
  const [leaders, setLeaders] = useState<{ id: string; name: string }[] | null>(null);
  const [leadersGoing, setLeadersGoing] = useState<string[]>(event.leaders_going ?? []);
  const [parentContact, setParentContact] = useState("");
  const [query, setQuery] = useState("");
  const [signup, setSignup] = useState<{ registrationIds: string[]; payIds: string[]; names: string[]; amountCents: number; guests?: number; guestsUpdated?: boolean; guestsExisting?: number; leaderName?: string | null } | null>(null);
  const [laterScout, setLaterScout] = useState<string | null>(null);
  const [method, setMethod] = useState<Method | null>(null);
  const [note, setNote] = useState("");
  const [showZelle, setShowZelle] = useState(false);
  const [paidVia, setPaidVia] = useState<"venmo" | "zelle" | null>(null);
  const [bringOpen, setBringOpen] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [pending, startTransition] = useTransition();
  const [going, setGoing] = useState(event.going);

  const camp = event.event_type === "camp" ? event.camp ?? null : null;
  const today = troopToday();
  // free: the troop collects nothing. A cost paid somewhere else (a ticket at the door, a council
  // fee) is shown to parents but never paid or tracked here.
  const free = event.cost_cents === 0;
  const outside = event.outside_cents ?? 0;
  const outsideWhere = event.outside_payee ? midSentence(event.outside_payee) : "somewhere else";
  const outsideReminder = !camp && outside ? `Remember the ${money(outside)} per scout, paid ${outsideWhere}.` : "";
  const costLine = camp
    ? "Paid on the council Parent Portal"
    : free && !outside
      ? "Free"
      : [free ? null : `${money(event.cost_cents)} per scout`, outside ? `${free ? "" : "+ "}${money(outside)} ${outsideWhere}` : null].filter(Boolean).join(" ");
  const open = event.state === "open";
  const daysLeft = event.signup_deadline ? daysUntil(event.signup_deadline) : null;

  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(""), 2800);
  };

  const chosen = scouts.filter((s) => selected[s.id]);
  const count = chosen.length + (notListed && typedName.trim() ? 1 : 0);
  const leaderPick = isLeader && leaderId ? leaders?.find((l) => l.id === leaderId) ?? null : null;
  const toggleLeader = (on: boolean) => {
    setIsLeader(on);
    if (on && leaders === null) tripLeaders(code).then(setLeaders).catch(() => setLeaders([]));
  };
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? scouts.filter((s) => s.display_name.toLowerCase().includes(q)) : scouts;
  }, [query, scouts]);

  const names = signup?.names ?? [];
  const joinedNames = names.length <= 1 ? names[0] ?? "" : names.slice(0, -1).join(", ") + " & " + names[names.length - 1];
  const payNote = `${event.title} – ${names.join(", ") || "scout name"}`;
  const laterName = scouts.find((s) => s.id === laterScout)?.display_name ?? "";
  const amountDue = signup ? signup.amountCents : event.cost_cents;

  function submitSignup() {
    setError("");
    startTransition(async () => {
      const res = await signUpScouts({
        code,
        scoutIds: chosen.map((s) => s.id),
        typedName: notListed ? typedName : "",
        parentName,
        guests: event.guests_allowed ? guests : 0,
        leaderId: !camp && leaderPick ? leaderPick.id : null,
        parentContact,
      });
      if (!res.ok) return setError(res.error);
      setSignup(res);
      setPaidVia(null);
      setShowZelle(false);
      setGoing((g) => g + res.newCount);
      if (res.leaderName) {
        const short = res.leaderName.trim().replace(/^(\S+).*\s(\S)\S*$/, "$1 $2.");
        setLeadersGoing((l) => (l.includes(short) ? l : [...l, short].sort()));
      }
      setIsLeader(false);
      setLeaderId("");
      // Nothing left to pay when every scout picked was already paid for.
      setScreen(free || res.amountCents === 0 || res.names.length === 0 ? "done" : "pay");
    });
  }

  function submitReport(m: Method | null = method) {
    if (!m) return;
    setMethod(m);
    setError("");
    startTransition(async () => {
      const res = await reportPayment({
        code,
        registrationIds: laterScout ? [] : signup?.payIds ?? [],
        scoutIds: laterScout ? [laterScout] : [],
        method: m,
        note,
      });
      if (!res.ok) return setError(res.error);
      if (res.count === 0)
        return setError("We couldn't find that scout signed up for this trip. Sign them up first, or ask a leader.");
      setScreen("done");
    });
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      flash("Copied");
    } catch {
      flash("Press and hold to copy");
    }
  }

  const showEvent = screen === "event" || ((screen === "pay" || screen === "method") && !laterScout);
  const backTo = screen === "pick" || screen === "later";

  return (
    <>
      <TopBar
        subtitle={event.troop_place}
        right={
          backTo ? (
            <button type="button" onClick={() => { setScreen("event"); setError(""); }} className={btn.secondary}>
              Back
            </button>
          ) : null
        }
      />

      {toast ? (
        <div role="status" className="anim-fade-up fixed left-1/2 top-24 z-50 w-[min(92vw,420px)] -translate-x-1/2 rounded-full bg-night/85 px-4 py-3 text-center text-[15px] font-semibold text-white shadow-lg">
          {toast}
        </div>
      ) : null}

      {showEvent ? (
        <main className="anim-fade-up mx-auto flex max-w-[560px] flex-col gap-4 px-5 pb-48 pt-5">
          <section className="relative overflow-hidden rounded-3xl bg-sa-blue px-5 pb-6 pt-5 text-white shadow-[0_12px_36px_rgba(0,63,135,.28)]">
            <svg aria-hidden width="220" height="220" viewBox="0 0 220 220" fill="none" stroke="#9AB3D5" strokeWidth="1.2" className="absolute -bottom-28 -right-20 opacity-30">
              <circle cx="110" cy="110" r="30" /><circle cx="110" cy="110" r="55" /><circle cx="110" cy="110" r="80" /><circle cx="110" cy="110" r="105" />
            </svg>
            <div className="relative flex flex-col gap-3">
              <span className="self-start rounded-full border border-white/30 bg-white/15 px-3 py-1.5 text-[14px] font-semibold">
                {TYPE_LABEL[event.event_type] ?? "Event"}
              </span>
              <h1 className="m-0 text-[31px] font-extrabold leading-[1.1] tracking-tight">{event.title}</h1>
              <p className="m-0 text-[17px] text-[#DCE6F3]">{whenText(event)}</p>
            </div>
          </section>

          <div className="grid grid-cols-2 gap-3">
            <SolidCard className="px-4 py-3.5">
              <div className="text-[14px] font-medium text-sa-gray">Cost</div>
              {camp ? (
                <>
                  <div className="text-[28px] font-extrabold tabular-nums text-sa-blue">{money(campPriceNow(camp, today))}</div>
                  <div className="text-[14px] text-sa-gray">{earlyOpen(camp, today) && camp.early_by ? `if paid by ${shortDate(camp.early_by)}` : "per scout"}</div>
                </>
              ) : (
                <>
                  <div className="text-[28px] font-extrabold tabular-nums text-sa-blue">{free ? (outside ? money(outside) : "Free") : money(event.cost_cents)}</div>
                  <div className="text-[14px] text-sa-gray">
                    {free ? (outside ? `per scout, ${outsideWhere}` : "no payment needed") : outside ? `per scout, + ${money(outside)} ${outsideWhere}` : "per scout"}
                  </div>
                </>
              )}
            </SolidCard>
            <SolidCard className={`px-4 py-3.5 ${daysLeft !== null && daysLeft <= 3 && open ? "ring-2 ring-sa-red" : ""}`}>
              <div className="text-[14px] font-medium text-sa-gray">Sign up by</div>
              <div className="text-[28px] font-extrabold">{event.signup_deadline ? shortDate(event.signup_deadline) : "—"}</div>
              <div className="text-[14px] text-sa-gray">
                {!open ? "Sign-ups closed" : daysLeft === null ? "No deadline" : daysLeft === 0 ? "Today" : `${daysLeft} day${daysLeft === 1 ? "" : "s"} left`}
              </div>
            </SolidCard>
          </div>

          {camp ? (
            <Card className="p-4">
              <div className="text-[17px] font-bold">How paying for camp works</div>
              <ul className="mb-0 mt-2 flex flex-col gap-1 pl-5 text-[16px] leading-relaxed">
                {campPriceLines(camp, today).map((l) => <li key={l}>{l}</li>)}
              </ul>
              <p className="mb-0 mt-2 text-[15px] leading-relaxed text-sa-gray">
                After you sign up, a leader sends you your own link to the council&apos;s Parent Portal. You pay there, not to the troop.
              </p>
            </Card>
          ) : null}

          {!camp && outside ? (
            <Card className="p-4">
              <div className="text-[17px] font-bold">{free ? "Paying for this trip" : "Another cost, not paid to the troop"}</div>
              <p className="mb-0 mt-1.5 text-[16px] leading-relaxed">
                {money(outside)} per scout, paid {outsideWhere}.{free ? " You don't pay the troop anything for this trip." : ` The troop's ${money(event.cost_cents)} is paid here after you sign up.`}
              </p>
              {event.outside_url ? (
                <a href={event.outside_url} target="_blank" rel="noopener noreferrer" className={btn.secondary + " mt-3 w-full"}>
                  <ExternalLink size={18} aria-hidden /> Open the page to pay or register
                </a>
              ) : null}
            </Card>
          ) : null}

          <Card className="overflow-hidden">
            {event.location ? (
              <Row icon={<MapPin size={22} aria-hidden />} title={event.location} />
            ) : null}
            {event.meet_details ? <Row icon={<Clock size={22} aria-hidden />} title={event.meet_details} /> : null}
            {event.what_to_bring ? (
              <>
                <button
                  type="button"
                  aria-expanded={bringOpen}
                  onClick={() => setBringOpen((v) => !v)}
                  className="flex min-h-14 w-full items-center gap-3.5 border-b border-sa-blue/10 px-4 py-3 text-left text-[17px] font-semibold"
                >
                  <Backpack size={22} className="text-sa-blue" aria-hidden />
                  <span className="flex-1">What to bring</span>
                  <ChevronRight size={20} className={`text-sa-gray transition-transform ${bringOpen ? "rotate-90" : ""}`} aria-hidden />
                </button>
                {bringOpen ? (
                  <ul className="anim-fade-in m-0 border-b border-sa-blue/10 py-2 pl-[52px] pr-5 text-[16px] leading-relaxed">
                    {event.what_to_bring.split("\n").filter(Boolean).map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                ) : null}
              </>
            ) : null}
            {event.description ? (
              <p className="m-0 whitespace-pre-line border-b border-sa-blue/10 px-4 py-3 text-[16px] leading-relaxed">{event.description}</p>
            ) : null}
            {event.leader_name ? (
              <Row icon={<User size={22} aria-hidden />} title={`Questions? ${event.leader_name}`} sub="Leader in charge" last />
            ) : null}
          </Card>

          <div className="flex items-center gap-2.5 px-1 text-[17px] font-semibold text-sa-blue">
            <Users size={22} aria-hidden /> {going} scout{going === 1 ? "" : "s"} going
            {event.spots_left !== null ? <span className="font-normal text-sa-gray">· {event.spots_left} spots left</span> : null}
          </div>
          {!camp && leadersGoing.length ? (
            <div className="-mt-1.5 px-1 text-[15px] text-sa-gray">Leaders going: {leadersGoing.join(", ")}</div>
          ) : null}

          <div className="grid grid-cols-2 gap-2.5">
            <a href={`/trip/${code}/calendar.ics`} className={btn.secondary + " min-h-[52px] bg-surface/85 text-[15px]"}>
              <CalendarPlus size={20} aria-hidden /> Add this trip
            </a>
            {calendarHref ? (
              <a href={calendarHref} className={btn.secondary + " min-h-[52px] bg-surface/85 text-[15px]"}>
                <CalendarRange size={20} aria-hidden /> All troop events
              </a>
            ) : null}
          </div>

          <UnitFooter />
        </main>
      ) : null}

      {screen === "event" ? (
        <div className="glass no-print fixed inset-x-0 bottom-0 z-20 rounded-t-3xl border-x-0 border-b-0 px-5 pb-[calc(20px+env(safe-area-inset-bottom))] pt-3.5">
          <div className="mx-auto flex max-w-[560px] flex-col gap-2">
            {open ? (
              <button type="button" onClick={() => { setSelected({}); setGuests(0); setScreen("pick"); }} className={btn.cta}>
                Sign up
              </button>
            ) : (
              <button type="button" disabled className={btn.cta}>
                {event.state === "full" ? "This trip is full" : "Sign-ups have closed"}
              </button>
            )}
            {!free ? (
              <button type="button" onClick={() => { setLaterScout(null); setScreen("later"); }} className={btn.quiet}>
                Already signed up? Report a payment
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {screen === "pick" ? (
        <main className="anim-fade-up mx-auto flex max-w-[560px] flex-col gap-3.5 px-5 pb-40 pt-5">
          <div>
            <h2 className="m-0 text-[28px] font-extrabold tracking-tight">Who&apos;s going?</h2>
            <p className="mt-1 text-[16px] text-sa-gray">
              {event.title} · {costLine}
            </p>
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
                  onClick={() => setSelected((cur) => ({ ...cur, [s.id]: !cur[s.id] }))}
                  className={`flex min-h-[60px] w-full items-center gap-3.5 border-b border-sa-blue/10 px-4 py-3 text-left transition-colors ${on ? "bg-sa-blue/[.07]" : ""}`}
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-soft text-[15px] font-bold text-sa-blue">
                    {s.display_name.replace(".", "").split(" ").map((w) => w[0]).join("")}
                  </span>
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
            {filtered.length === 0 ? <p className="m-0 px-4 py-5 text-[16px] text-sa-gray">No scouts match that search.</p> : null}
            <button
              type="button"
              aria-expanded={notListed}
              onClick={() => setNotListed((v) => !v)}
              className="flex min-h-14 w-full items-center gap-2.5 px-4 py-3 text-left text-[16px] font-semibold text-sa-blue"
            >
              <span className="flex-1">My scout isn&apos;t listed</span>
              <ChevronRight size={20} className={`transition-transform ${notListed ? "rotate-90" : ""}`} aria-hidden />
            </button>
            {notListed ? (
              <div className="anim-fade-in px-4 pb-4">
                <label className={labelCls}>
                  Scout&apos;s first and last name
                  <input value={typedName} onChange={(e) => setTypedName(e.target.value)} maxLength={80} className={field} />
                </label>
                <p className="mt-1 text-[14px] text-sa-gray">A leader will add them to the troop list.</p>
              </div>
            ) : null}
          </Card>
          {event.guests_allowed ? (
            <Card className="flex items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <div id="guests-label" className="text-[17px] font-semibold">Family members coming</div>
                <div className="text-[14px] text-sa-gray">Parents, brothers or sisters. Don&apos;t count the scouts.</div>
              </div>
              <div role="group" aria-labelledby="guests-label" className="flex items-center gap-2">
                <button type="button" aria-label="One fewer" disabled={guests === 0} onClick={() => setGuests((g) => Math.max(0, g - 1))} className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface text-[22px] font-bold text-sa-blue disabled:opacity-40">−</button>
                <span aria-live="polite" className="w-7 text-center text-[22px] font-extrabold tabular-nums">{guests}</span>
                <button type="button" aria-label="One more" disabled={guests >= 10} onClick={() => setGuests((g) => Math.min(10, g + 1))} className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface text-[22px] font-bold text-sa-blue disabled:opacity-40">+</button>
              </div>
            </Card>
          ) : null}
          {!camp ? (
            <Card className="flex flex-col gap-3 p-4">
              <label className="flex min-h-11 items-center gap-3 text-[17px] font-semibold">
                <input type="checkbox" checked={isLeader} onChange={(e) => toggleLeader(e.target.checked)} className="h-6 w-6 shrink-0 accent-sa-blue" />
                I&apos;m a registered leader and I&apos;m going
              </label>
              {isLeader ? (
                <label className={labelCls + " anim-fade-in"}>
                  Your name
                  <select value={leaderId} onChange={(e) => setLeaderId(e.target.value)} className={field}>
                    <option value="">{leaders === null ? "Loading…" : "Pick your name"}</option>
                    {(leaders ?? []).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                  </select>
                  <span className="text-[14px] font-normal text-sa-gray">Only registered leaders can chaperone. Not on the list? Tell the leader in charge.</span>
                </label>
              ) : null}
            </Card>
          ) : null}
          <div className="flex flex-col gap-2.5">
            <div className="text-[15px] font-semibold text-sa-gray">Your contact info (optional)</div>
            <label className={labelCls}>
              Parent name
              <input value={parentName} onChange={(e) => setParentName(e.target.value)} maxLength={80} autoComplete="name" className={field} />
            </label>
            <label className={labelCls}>
              Phone or email
              <input value={parentContact} onChange={(e) => setParentContact(e.target.value)} maxLength={120} placeholder="So a leader can reach you" className={field} />
            </label>
            <p className="m-0 text-[14px] text-sa-gray">Enter an email to get a confirmation with a link to add the trip to your calendar.</p>
          </div>
          <ErrorNote>{error}</ErrorNote>
          <div className="glass fixed inset-x-0 bottom-0 z-20 rounded-t-3xl border-x-0 border-b-0 px-5 pb-[calc(20px+env(safe-area-inset-bottom))] pt-3.5">
            <div className="mx-auto max-w-[560px]">
              <button type="button" disabled={(count === 0 && !leaderPick) || pending} onClick={submitSignup} className={btn.cta + " w-full"}>
                {pending ? "Signing up…" : count === 0 && leaderPick ? `Sign up ${leaderPick.name}` : count === 0 ? "Tap a name to choose" : count === 1 ? `Sign up ${chosen[0]?.display_name ?? typedName}` : `Sign up ${count} scouts`}
              </button>
            </div>
          </div>
        </main>
      ) : null}

      {screen === "later" || (screen === "method" && laterScout) ? (
        <main className="anim-fade-up mx-auto flex max-w-[560px] flex-col gap-3.5 px-5 pb-10 pt-5">
          <div>
            <h2 className="m-0 text-[28px] font-extrabold tracking-tight">Report a payment</h2>
            <p className="mt-1 text-[16px] text-sa-gray">Tap your scout, then say how you paid.</p>
          </div>
          <Card className="overflow-hidden">
            {scouts.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => { setLaterScout(s.id); setMethod(null); setError(""); setScreen("method"); }}
                className="flex min-h-[58px] w-full items-center gap-3 border-b border-sa-blue/10 px-4 py-3 text-left"
              >
                <span className="flex-1 text-[17px] font-semibold">{s.display_name}</span>
                <ChevronRight size={20} className="text-sa-pale" aria-hidden />
              </button>
            ))}
          </Card>
        </main>
      ) : null}

      {screen === "pay" || screen === "method" ? (
        <div aria-hidden onClick={() => setScreen(laterScout ? "later" : "event")} className="anim-fade-in fixed inset-0 z-30 bg-[rgba(10,26,51,.32)] backdrop-blur-[6px]" />
      ) : null}

      {screen === "pay" && signup ? (
        <Sheet label="Pay for the trip">
          <div className="flex items-center gap-3">
            <span className="anim-pop flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ok text-white">
              <Check size={24} strokeWidth={3} aria-hidden />
            </span>
            <div>
              <div className="text-[20px] font-extrabold">{joinedNames} {names.length === 1 ? "is" : "are"} signed up!</div>
              <div className="text-[15px] text-sa-gray">
                Amount due: <strong className="tabular-nums text-sa-blue">{money(signup.amountCents)}</strong>
              </div>
            </div>
          </div>
          {event.venmo_username ? (
            <a
              href={venmoLink(event.venmo_username, signup.amountCents, payNote)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setPaidVia("venmo")}
              className={btn.cta + " w-full gap-2"}
            >
              <Smartphone size={22} aria-hidden /> Pay {money(signup.amountCents)} with Venmo
            </a>
          ) : null}
          {event.zelle_contact ? (
            <button
              type="button"
              aria-expanded={showZelle}
              onClick={() => {
                const opening = !showZelle;
                setShowZelle(opening);
                setPaidVia(opening ? "zelle" : null);
              }}
              className={btn.secondary + " w-full gap-2"}
            >
              <Landmark size={20} aria-hidden /> Pay with Zelle
            </button>
          ) : null}
          {showZelle && event.zelle_contact ? (
            <CopyRow label="Send Zelle to" value={event.zelle_contact} onCopy={copy} />
          ) : null}
          <CopyRow label="Put this in the payment note" value={payNote} onCopy={copy} />
          <ErrorNote>{error}</ErrorNote>
          {paidVia ? (
            <>
              <button type="button" disabled={pending} onClick={() => submitReport(paidVia)} className={btn.primary}>
                {pending ? "Sending…" : `I paid with ${paidVia === "venmo" ? "Venmo" : "Zelle"}`}
              </button>
              <button type="button" onClick={() => { setMethod(null); setScreen("method"); }} className={btn.quiet}>
                I paid another way
              </button>
            </>
          ) : (
            <button type="button" onClick={() => { setMethod(null); setScreen("method"); }} className={btn.primary}>
              I&apos;ve paid
            </button>
          )}
          <button
            type="button"
            onClick={() => { setScreen("event"); flash("Signed up! Report your payment here any time."); }}
            className={btn.quiet}
          >
            I&apos;ll pay later
          </button>
        </Sheet>
      ) : null}

      {screen === "method" ? (
        <Sheet label="How did you pay?">
          <div>
            <div className="text-[22px] font-extrabold">How did you pay?</div>
            <div className="text-[15px] text-sa-gray">
              {(laterScout ? laterName : joinedNames) || "Your scout"} · {money(laterScout ? event.cost_cents : amountDue)}
            </div>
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
              {m === "cash" ? "Cash" : m === "check" ? "Check" : METHOD_LABEL[m]}
            </button>
          ))}
          <label className={labelCls}>
            Note (optional)
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="e.g. paid for both brothers" className={field} />
          </label>
          <ErrorNote>{error}</ErrorNote>
          <button type="button" disabled={!method || pending} onClick={() => submitReport()} className={btn.primary}>
            {pending ? "Sending…" : method ? "Report payment" : "Choose a method"}
          </button>
        </Sheet>
      ) : null}

      {screen === "done" ? (
        <main className="anim-fade-in relative mx-auto flex max-w-[520px] flex-col items-center gap-4 px-6 pb-10 pt-12 text-center">
          <Confetti />
          <span className="anim-pop flex h-24 w-24 items-center justify-center rounded-full bg-ok text-white shadow-[0_14px_36px_rgba(30,123,69,.35)]">
            <Check size={52} strokeWidth={2.6} aria-hidden />
          </span>
          {method ? (
            <>
              <h2 className="m-0 text-[30px] font-extrabold tracking-tight">Thanks! Payment reported</h2>
              <Card className="w-full p-4 text-left">
                <dl className="m-0 flex flex-col gap-2.5 text-[17px]">
                  <div className="flex justify-between gap-3"><dt className="text-sa-gray">Scout</dt><dd className="m-0 text-right font-bold">{laterScout ? laterName : joinedNames}</dd></div>
                  <div className="flex justify-between gap-3"><dt className="text-sa-gray">Amount</dt><dd className="m-0 font-bold tabular-nums">{money(laterScout ? event.cost_cents : amountDue)}</dd></div>
                  <div className="flex justify-between gap-3"><dt className="text-sa-gray">Paid with</dt><dd className="m-0 font-bold">{METHOD_LABEL[method]}</dd></div>
                </dl>
                <span className="mt-3 inline-flex items-center gap-2 rounded-full border border-pending-border bg-pending-bg px-3 py-2 text-[15px] font-semibold text-pending">
                  <Hourglass size={16} aria-hidden /> Reported — a leader will confirm
                </span>
              </Card>
              <p className="m-0 text-[16px] leading-relaxed text-sa-gray">
                It changes to <strong className="text-ok">Paid ✓</strong> once a leader checks the troop&apos;s {METHOD_LABEL[method]} account.
              </p>
              {outsideReminder ? <p className="m-0 text-[16px] font-semibold leading-relaxed">{outsideReminder}</p> : null}
            </>
          ) : (
            <>
              <h2 className="m-0 text-[30px] font-extrabold tracking-tight">You&apos;re in!</h2>
              {signup?.leaderName ? <p className="m-0 text-[17px] font-semibold">{signup.leaderName} is going as a leader.</p> : null}
              {signup?.guestsUpdated ? <p className="m-0 text-[17px] font-semibold">Family members updated to {signup.guests}.</p> : null}
              {signup?.guestsExisting ? <p className="m-0 text-[17px] font-semibold">You already said {signup.guestsExisting} family member{signup.guestsExisting === 1 ? "" : "s"}. To change it, tell the leader in charge.</p> : null}
              {names.length ? <p className="m-0 text-[17px] text-sa-gray">{joinedNames} {names.length === 1 ? "is" : "are"} signed up for {event.title}{signup?.guests && !signup.guestsUpdated ? `, with ${signup.guests} family member${signup.guests === 1 ? "" : "s"}` : ""}. {camp ? "A leader will send you your own council Parent Portal link to pay for camp." : free ? (outside ? `Nothing to pay the troop. ${outsideReminder}` : "No payment needed.") : outside ? `They're already paid for with the troop. ${outsideReminder}` : "They're already paid for, so there's nothing more to pay."}</p> : null}
            </>
          )}
          <button
            type="button"
            onClick={() => { setScreen("event"); setSelected({}); setMethod(null); setLaterScout(null); setSignup(null); setGuests(0); setNote(""); setPaidVia(null); setShowZelle(false); }}
            className={btn.primary + " mt-2 w-full"}
          >
            Back to the event
          </button>
        </main>
      ) : null}
    </>
  );
}

function Row({ icon, title, sub, last }: { icon: React.ReactNode; title: string; sub?: string; last?: boolean }) {
  return (
    <div className={`flex items-start gap-3.5 px-4 py-3.5 ${last ? "" : "border-b border-sa-blue/10"}`}>
      <span className="mt-px shrink-0 text-sa-blue">{icon}</span>
      <div>
        <div className="whitespace-pre-line text-[17px] font-semibold">{title}</div>
        {sub ? <div className="text-[15px] text-sa-gray">{sub}</div> : null}
      </div>
    </div>
  );
}

export function Sheet({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="dialog" aria-modal="true" aria-label={label} className="glass-strong anim-sheet-up fixed inset-x-0 bottom-0 z-40 rounded-t-[28px] border-x-0 border-b-0 shadow-[0_-12px_40px_rgba(0,30,70,.18)]">
      <div className="mx-auto flex max-h-[88dvh] max-w-[560px] flex-col gap-3.5 overflow-y-auto [&>*]:shrink-0 px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-2.5">
        <div aria-hidden className="h-[5px] w-10 self-center rounded bg-line" />
        {children}
      </div>
    </div>
  );
}

export function CopyRow({ label, value, onCopy }: { label: string; value: string; onCopy: (v: string) => void }) {
  return (
    <div className="flex items-center gap-2.5 rounded-[14px] bg-soft px-3.5 py-3">
      <div className="min-w-0 flex-1">
        <div className="text-[14px] text-sa-gray">{label}</div>
        <div className="break-words text-[16px] font-semibold">{value}</div>
      </div>
      <button type="button" onClick={() => onCopy(value)} className="flex h-11 items-center gap-1.5 rounded-xl border border-sa-pale bg-surface px-3.5 text-[15px] font-semibold text-sa-blue">
        <Copy size={16} aria-hidden /> Copy
      </button>
    </div>
  );
}

export function Confetti() {
  const colors = ["#003F87", "#9AB3D5", "#CE1126", "#D6CEBD", "#003F87", "#FFFFFF"];
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-8">
      {Array.from({ length: 18 }, (_, i) => (
        <span
          key={i}
          className="absolute h-[9px] w-[9px] rounded-[2px]"
          style={{
            left: `${8 + ((i * 53) % 84)}%`,
            background: colors[i % colors.length],
            opacity: 0,
            animation: `fall 1.4s ease-out ${(i % 6) * 0.08}s 1 both`,
          }}
        />
      ))}
    </div>
  );
}

