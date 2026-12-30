/** Texts for codes used by the API, kept in one place so every page uses the same words. */
import type { CalculationStatus, Classification, ScoringRule } from "./api/types";

/** In the order in which they are shown. */
export const CLASSIFICATIONS: Classification[] = ["GENERAL", "POINTS", "MOUNTAINS"];

/** `Record` makes TypeScript report an error when the API adds a value without a label here. */
export const CLASSIFICATION_LABELS: Record<Classification, string> = {
  GENERAL: "General (yellow)",
  POINTS: "Points (green)",
  MOUNTAINS: "Mountains (polka dot)"
};

export const SCORING_RULE_LABELS: Record<ScoringRule, string> = {
  STAGE_PLACING: "Stage placing",
  POSITION_BONUS: "Position bonus",
  YELLOW_JERSEY: "Yellow jersey",
  WHITE_JERSEY: "White jersey",
  GREEN_JERSEY: "Green jersey",
  POLKA_DOT_JERSEY: "Polka dot jersey",
  MOST_COMBATIVE: "Most combative rider",
  WITHDRAWAL: "Withdrawal",
  KLUNS_PLACING: "Kluns in the top 20",
  KLUNS_LAST_FIVE: "Kluns in the last five",
  KLUNS_WITHDRAWAL: "Kluns withdrew"
};

export const STATUS_LABELS: Record<CalculationStatus, string> = {
  PENDING: "saved, not calculated yet",
  FAILED: "saved, calculation failed",
  PUBLISHED: "published"
};

export const FINAL_STAGE = 21;

export const NATIONALITY_POSITION = 11;
const RESERVE_1_POSITION = 12;
const RESERVE_2_POSITION = 13;
const KLUNS_POSITION = 14;

/** The role that belongs to a team position (GR-09). */
export function positionRole(position: number): string {
  switch (position) {
    case NATIONALITY_POSITION:
      return "Nationality rider";
    case RESERVE_1_POSITION:
      return "Reserve 1";
    case RESERVE_2_POSITION:
      return "Reserve 2";
    case KLUNS_POSITION:
      return "Kluns";
    default:
      return "Standard";
  }
}

const dutchTimeFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "full",
  timeStyle: "short",
  timeZone: "Europe/Amsterdam"
});

/** Always Dutch time, whatever the time zone of the visitor (GR-03). */
export function formatDutchTime(instant: string): string {
  return `${dutchTimeFormat.format(new Date(instant))} (Dutch time)`;
}
