"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

// The <html> class is the single source of truth; the inline script in layout.tsx sets it before paint.
const subscribe = (onChange: () => void) => {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
};
const isDark = () => document.documentElement.classList.contains("dark");

export function ThemeToggle({ className = "" }: { className?: string }) {
  const dark = useSyncExternalStore(subscribe, isDark, () => false);
  const toggle = () => {
    const next = !isDark();
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {
      // Private browsing: the choice lasts until the page is closed.
    }
  };
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Light mode" : "Dark mode"}
      className={"no-print flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sa-blue/10 text-sa-blue " + className}
    >
      {dark ? <Sun size={21} aria-hidden /> : <Moon size={20} aria-hidden />}
    </button>
  );
}
