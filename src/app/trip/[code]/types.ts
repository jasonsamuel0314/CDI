import type { CampInfo } from "@/lib/camp";

export type PublicEvent =
  | { state: "ended" | "cancelled"; title?: string; troop_name: string; troop_place: string }
  | {
      state: "open" | "closed" | "full";
      title: string;
      event_type: string;
      description: string | null;
      location: string | null;
      starts_on: string;
      ends_on: string;
      meet_details: string | null;
      cost_cents: number;
      guests_allowed?: boolean;
      leaders_going?: string[];
      outside_cents?: number;
      outside_payee?: string | null;
      outside_url?: string | null;
      starts_at?: string | null; // "HH:MM"
      ends_at?: string | null;
      signup_deadline: string | null;
      what_to_bring: string | null;
      leader_name: string | null;
      going: number;
      spots_left: number | null;
      venmo_username: string;
      zelle_contact: string;
      troop_name: string;
      troop_place: string;
      camp?: CampInfo | null;
    };

export type PublicScout = { id: string; display_name: string; patrol: string | null };

export type SignupResult =
  | { ok: true; registrationIds: string[]; names: string[]; amountCents: number; newCount: number; payIds: string[]; guests: number; guestsUpdated: boolean; guestsExisting: number; leaderName: string | null }
  | { ok: false; error: string };

export type OpenEvent = Extract<PublicEvent, { state: "open" | "closed" | "full" }>;
