"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { Check, Circle, Eye, EyeOff } from "lucide-react";
import { btn, field, labelCls } from "./ui";

export function SubmitButton({
  children, pendingText = "Saving…", className = btn.primary, disabled,
}: { children: React.ReactNode; pendingText?: string; className?: string; disabled?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending || disabled} className={className} aria-busy={pending}>
      {pending ? pendingText : children}
    </button>
  );
}

export function PasswordField({
  name = "password", label = "Password", autoComplete = "current-password", checklist = false, value, onChange,
}: {
  name?: string; label?: string; autoComplete?: string; checklist?: boolean;
  value?: string; onChange?: (v: string) => void;
}) {
  const [show, setShow] = useState(false);
  const [own, setOwn] = useState("");
  const v = value ?? own;
  const rules = [
    { ok: v.length >= 10, text: "At least 10 characters" },
    { ok: /[A-Za-z]/.test(v) && /\d/.test(v), text: "Letters and numbers" },
  ];
  return (
    <div className="flex flex-col gap-2">
      <label className={labelCls}>
        {label}
        <span className="relative">
          <input
            name={name}
            type={show ? "text" : "password"}
            autoComplete={autoComplete}
            required
            value={v}
            onChange={(e) => (onChange ? onChange(e.target.value) : setOwn(e.target.value))}
            className={field + " pr-14"}
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? "Hide password" : "Show password"}
            className="absolute right-1 top-1 flex h-11 w-11 items-center justify-center rounded-xl text-sa-gray"
          >
            {show ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
          </button>
        </span>
      </label>
      {checklist ? (
        <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[15px]">
          {rules.map((r) => (
            <li key={r.text} className={`flex items-center gap-2 ${r.ok ? "font-semibold text-ok" : "text-sa-gray"}`}>
              {r.ok ? <Check size={16} strokeWidth={3} aria-hidden /> : <Circle size={14} aria-hidden />}
              {r.text}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
