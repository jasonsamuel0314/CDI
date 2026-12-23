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

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const KEEP: Record<string, string> = { b: "b", strong: "b", i: "i", em: "i", u: "u", ul: "ul", ol: "ol", li: "li", p: "p", div: "p" };

/**
 * The draft as clean HTML: only simple tags, no styles. Editing can leave styled spans behind
 * (with this site's colors, even dark-mode ones), which would look wrong in Scoutbook.
 */
function cleanHtml(root: Node): string {
  let out = "";
  root.childNodes.forEach((node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      out += esc(node.textContent ?? "");
      return;
    }
    if (!(node instanceof HTMLElement)) return;
    const tag = node.tagName.toLowerCase();
    const inner = cleanHtml(node);
    if (tag === "br") out += "<br>";
    else if (tag === "a") {
      const href = node.getAttribute("href") ?? "";
      out += /^https?:\/\//i.test(href) ? `<a href="${esc(href)}">${inner}</a>` : inner;
    } else if (KEEP[tag]) out += `<${KEEP[tag]}>${inner}</${KEEP[tag]}>`;
    else out += inner;
  });
  return out;
}

export function ScoutbookEmail({ html }: { html: string }) {
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState(0);
  // The leader's edits, kept when the sheet closes (a stray tap or Escape shouldn't lose them).
  const [draft, setDraft] = useState<string | null>(null);
  const [base, setBase] = useState(html);
  if (base !== html) {
    // The trip itself changed: start from the new details.
    setBase(html);
    setDraft(null);
  }
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const copy = async () => {
    const el = box.current;
    if (!el) return;
    setFailed(false);
    const text = plainText(el);
    try {
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/html": new Blob([cleanHtml(el)], { type: "text/html" }),
            "text/plain": new Blob([text], { type: "text/plain" }),
          }),
        ]);
      } else {
        await navigator.clipboard.writeText(text);
      }
    } catch {
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        setFailed(true);
        return;
      }
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2500);
  };

  const close = () => {
    if (box.current) setDraft(cleanHtml(box.current));
    setOpen(false);
    setCopied(false);
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={btn.secondary}>
        <Mail size={18} aria-hidden /> Draft Scoutbook email
      </button>
      <Sheet open={open} onClose={close} title="Email for Scoutbook">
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
          dangerouslySetInnerHTML={{ __html: draft ?? html }}
        />
        <button type="button" onClick={copy} className={btn.primary}>
          {copied ? <Check size={20} aria-hidden /> : null}
          <span aria-live="polite">{copied ? "Copied! Now paste it in Scoutbook" : "Copy email"}</span>
        </button>
        {failed ? <p role="alert" className="m-0 text-[15px] text-sa-red">Your browser blocked copying. Select the text above, then copy it.</p> : null}
        <button type="button" onClick={() => { setDraft(null); setVersion((v) => v + 1); setCopied(false); }} className={btn.quiet}>
          Start over from the trip details
        </button>
      </Sheet>
    </>
  );
}
