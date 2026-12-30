"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import { Archive, ArchiveRestore, Ban, QrCode, Rocket, Share2, Undo2 } from "lucide-react";
import { setEventState } from "@/app/leader/actions";
import { CopyButton } from "@/components/copy-button";
import { Sheet } from "@/components/sheet";
import { ErrorNote, btn } from "@/components/ui";
import { ScoutbookEmail } from "./scoutbook-email";

const noop = () => () => {};

export function ShareCard({
  link, qrSvg, title, fresh, emailHtml, freshText = "Event created! Now share the link in Scoutbook.", shareText = `Sign up for ${title}`, qrTitle = "Scan to sign up",
}: { link: string; qrSvg: string; title: string; fresh: boolean; emailHtml: string; freshText?: string; shareText?: string; qrTitle?: string }) {
  const [qr, setQr] = useState(false);
  const canShare = useSyncExternalStore(noop, () => "share" in navigator, () => false);
  return (
    <div className={`glass shadow-float flex flex-col gap-3 rounded-[20px] p-4 ${fresh ? "ring-2 ring-ok" : ""}`}>
      {fresh ? <div className="text-[17px] font-bold text-ok">{freshText}</div> : null}
      <div>
        <div className="text-[14px] text-sa-gray">Link for parents</div>
        <div className="break-all text-[16px] font-semibold text-sa-blue">{link}</div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <CopyButton value={link} />
        <button type="button" onClick={() => setQr(true)} className={btn.secondary}><QrCode size={18} aria-hidden /> QR code</button>
      </div>
      <ScoutbookEmail html={emailHtml} />
      {canShare ? (
        <button type="button" onClick={() => navigator.share({ title, text: shareText, url: link }).catch(() => {})} className={btn.quiet}>
          <Share2 size={18} aria-hidden className="mr-1.5" /> Share…
        </button>
      ) : null}
      <Sheet open={qr} onClose={() => setQr(false)} title={qrTitle}>
        <p className="m-0 text-[16px] text-sa-gray">Show this at a meeting. Scouts scan it with their phone camera.</p>
        <div className="mx-auto w-full max-w-[320px] rounded-3xl bg-surface p-4" dangerouslySetInnerHTML={{ __html: qrSvg }} />
        <div className="text-center text-[18px] font-bold">{title}</div>
      </Sheet>
    </div>
  );
}

export function EventActions({ eventId, archived, status }: { eventId: string; archived: boolean; status: "draft" | "open" | "cancelled" }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const run = (op: Parameters<typeof setEventState>[1], confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    start(async () => {
      setError("");
      const res = await setEventState(eventId, op);
      if (!res.ok) setError(res.error);
    });
  };
  return (
    <div className="flex flex-col gap-2">
      {status === "draft" ? (
        <button type="button" disabled={pending} onClick={() => run("publish")} className={btn.primary}><Rocket size={20} aria-hidden /> Publish — turn the link on</button>
      ) : null}
      {archived ? (
        <button type="button" disabled={pending} onClick={() => run("reopen", "Reopen this event? Its link will work again.")} className={btn.secondary}>
          <ArchiveRestore size={20} aria-hidden /> Reopen event
        </button>
      ) : (
        <button type="button" disabled={pending} onClick={() => run("archive", "Archive now? The link stops working. You keep the roster and payments.")} className={btn.secondary}>
          <Archive size={20} aria-hidden /> Archive now
        </button>
      )}
      {status === "cancelled" ? (
        <button type="button" disabled={pending} onClick={() => run("restore")} className={btn.quiet}><Undo2 size={18} aria-hidden className="mr-1.5" /> Un-cancel</button>
      ) : (
        <button type="button" disabled={pending} onClick={() => run("cancel", "Cancel this event? Parents who open the link will see it was cancelled.")} className={btn.quiet + " text-sa-red"}>
          <Ban size={18} aria-hidden className="mr-1.5" /> Cancel event
        </button>
      )}
      {!archived ? <p className="m-0 text-center text-[14px] text-sa-gray">Archives by itself the day after it ends.</p> : null}
      <ErrorNote>{error}</ErrorNote>
    </div>
  );
}
