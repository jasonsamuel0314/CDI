/** Ranks a scout can have a Scoutmaster conference and Board of Review for. */
export const RANKS = ["Scout", "Tenderfoot", "Second Class", "First Class", "Star", "Life", "Eagle"] as const;
export type Rank = (typeof RANKS)[number];

export type Stage = "conference" | "board" | "done";
export type Step = "conference" | "board";

/** Finished records stay on the Done list (and in the database) this many days after the board. */
export const DONE_DAYS = 60;

export type AdvancementRow = {
  id: string;
  rank: Rank;
  stage: Stage;
  ready_on: string;
  conference_planned_on: string | null;
  conference_plan_note: string | null;
  conference_on: string | null;
  board_planned_on: string | null;
  board_plan_note: string | null;
  board_on: string | null;
  scouts: { first_name: string; last_name: string; patrol: string | null } | null;
  conference_leader: { name: string } | null;
  board_leader: { name: string } | null;
};

export const ADVANCEMENT_COLUMNS =
  "id, rank, stage, ready_on, conference_planned_on, conference_plan_note, conference_on, board_planned_on, board_plan_note, board_on, " +
  "scouts(first_name, last_name, patrol), conference_leader:accounts!advancements_conference_by_fkey(name), board_leader:accounts!advancements_board_by_fkey(name)";
