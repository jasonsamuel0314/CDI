import type { CampSchedule, CampPick } from "@/lib/camp";

/** What public_camp_family() returns for a family's camp page. */
export type FamilyCamp = CampSchedule & {
  scout: string;
  title: string;
  starts_on: string;
  ends_on: string;
  state: "open" | "not_yet" | "closed" | "ended";
  opens_on: string | null;
  picks_due: string | null;
  deposit_paid: boolean;
  paid_in_full: boolean;
  portal_url: string | null;
  picks: CampPick[];
};
