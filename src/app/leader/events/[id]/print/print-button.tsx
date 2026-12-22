"use client";

import { Printer } from "lucide-react";
import { useRouter } from "next/navigation";
import { btn } from "@/components/ui";

export function PrintButton() {
  const router = useRouter();
  return (
    <div className="flex gap-2">
      <button type="button" onClick={() => router.back()} className={btn.secondary}>Back</button>
      <button type="button" onClick={() => window.print()} className={btn.primary + " h-12"}><Printer size={20} aria-hidden /> Print or save PDF</button>
    </div>
  );
}
