"use client";

import { useRef, useState } from "react";
import { Check, Mail } from "lucide-react";
import { Sheet } from "@/components/sheet";
import { btn } from "@/components/ui";

/** The draft as plain text, for apps that paste without formatting: bullets become "• " lines. */
function plainText(root: HTMLElement): string {
  const blocks: string[] = [];
  root.childNodes.forEach((node) => {
    if (node instanceof HTMLUListElement || node instanceof HTMLOListElement) {
      blocks.push([...node.children].map((li) => "• " + (li as HTMLElement).innerText.trim()).join("\n"));
    } else {
      const text = node instanceof HTMLElement ? node.innerText : (node.textContent ?? "");
      if (text.trim()) blocks.push(text.trim());
    }
  });
  return blocks.join("\n\n");
}

export function ScoutbookEmail({ html }: { html: string }) {
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState(0);
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const copy = async () => {
    const el = box.current;
    if (!el) return;
    setFailed(false);
    try {
      const text = plainText(el);
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/html": new Blob([el.innerHTML], { type: "text/html" }),
            "text/plain": new Blob([text], { type: "text/plain" }),
          }),
        ]);
      } else {
        await navigator.clipboard.writeText(text);
      }
    } catch {
      // Older browsers: select the draft and copy it the old way (keeps the formatting too).
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      const ok = document.execCommand("copy");
      sel?.removeAllRanges();
      if (!ok) {
        setFailed(true);
        return;
      }
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2500);
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={btn.secondary}>
        <Mail size={18} aria-hidden /> Draft Scoutbook email
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Email for Scoutbook">
        <p className="m-0 text-[16px] text-sa-gray">Tap the text to change anything. Then copy it and paste it into a new Scoutbook message.</p>
        <div
          key={version}
          ref={box}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label="Email draft"
          spellCheck
          className="rounded-2xl border-[1.5px] border-sa-blue/25 bg-surface px-3.5 py-2 text-[15px] leading-[1.45] text-ink outline-none focus:border-sa-blue [&_a]:text-sa-blue dark:[&_a]:text-[#8fbaf2] [&_a]:underline [&_a]:break-all [&_p]:my-2 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-6"
          dangerouslySetInnerHTML={{ __html: html }}
        />
        <button type="button" onClick={copy} className={btn.primary}>
          {copied ? <Check size={20} aria-hidden /> : null}
          <span aria-live="polite">{copied ? "Copied! Now paste it in Scoutbook" : "Copy email"}</span>
        </button>
        {failed ? <p role="alert" className="m-0 text-[15px] text-sa-red">Your browser blocked copying. Select the text above, then copy it.</p> : null}
        <button type="button" onClick={() => { setVersion((v) => v + 1); setCopied(false); }} className={btn.quiet}>
          Start over from the trip details
        </button>
      </Sheet>
    </>
  );
}
