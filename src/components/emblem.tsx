import { Tent } from "lucide-react";
import { HAS_OFFICIAL_EMBLEM } from "@/lib/brand";

export function Emblem({ size = 40 }: { size?: number }) {
  if (!HAS_OFFICIAL_EMBLEM) {
    return (
      <span
        aria-hidden
        style={{ width: size, height: size }}
        className="flex shrink-0 items-center justify-center rounded-[10px] bg-sa-blue text-white"
      >
        <Tent size={Math.round(size * 0.55)} strokeWidth={2} />
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/brand/emblem.svg"
      alt="Scouting America emblem"
      width={size}
      height={size}
      style={{ width: size, height: size, padding: Math.round(size * 0.12) }}
      className="shrink-0 rounded-[10px] bg-white object-contain"
    />
  );
}
