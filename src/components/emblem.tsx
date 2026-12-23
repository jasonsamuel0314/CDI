import { TROOP_HOME, TROOP_LOGO } from "@/lib/brand";

export function Emblem({ size = 40 }: { size?: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={TROOP_LOGO}
      alt="Troop 61 logo"
      width={size}
      height={size}
      style={{ width: size, height: size, padding: Math.round(size * 0.06) }}
      className="shrink-0 rounded-full bg-white object-contain shadow-[0_2px_8px_rgba(0,63,135,.15)]"
    />
  );
}

/** The logo at the top of a page: always goes to the troop's main home page. */
export function HomeEmblem({ size = 40 }: { size?: number }) {
  return (
    <a href={TROOP_HOME} aria-label="Troop 61 home page" title="Troop 61 home page" className="shrink-0 rounded-full">
      <Emblem size={size} />
    </a>
  );
}
