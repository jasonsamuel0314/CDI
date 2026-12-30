"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, House, Settings, Users, Wallet } from "lucide-react";

const TABS = [
  { href: "/leader", label: "Home", icon: House, tour: "home" },
  { href: "/leader/events", label: "Events", icon: CalendarDays, tour: "events" },
  { href: "/leader/payments", label: "Payments", icon: Wallet, tour: "payments" },
  { href: "/leader/scouts", label: "Roster", icon: Users, tour: "roster" },
  { href: "/leader/settings", label: "Settings", icon: Settings, tour: "settings" },
];

export function LeaderNav() {
  const path = usePathname();
  if (path.endsWith("/print")) return null;
  return (
    <nav aria-label="Leader sections" className="glass-strong no-print fixed inset-x-3 bottom-[calc(12px+env(safe-area-inset-bottom))] z-20 mx-auto max-w-[560px] rounded-[26px] shadow-[0_10px_36px_rgba(0,30,70,.18)]">
      <ul className="m-0 grid list-none grid-cols-5 p-1.5">
        {TABS.map(({ href, label, icon: Icon, tour }) => {
          // Home also covers tools reached from its tiles, like Conferences & boards.
          const active = href === "/leader" ? path === "/leader" || path.startsWith("/leader/advancement") || path.startsWith("/leader/fees") : path.startsWith(href);
          return (
            <li key={href}>
              <Link
                href={href}
                data-tour={tour}
                aria-current={active ? "page" : undefined}
                className={`flex h-[58px] flex-col items-center justify-center gap-0.5 rounded-[20px] text-[12px] font-semibold transition sm:text-[13px] ${active ? "bg-sa-blue text-white" : "text-sa-gray"}`}
              >
                <Icon size={22} aria-hidden />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
