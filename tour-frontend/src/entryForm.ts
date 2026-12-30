/**
 * Conversion between the entry form and the API, without any React code. Keeping this apart
 * leaves the components with only what is on the screen.
 */
import type { Classification, EntryData, Rider } from "./api/types";
import { CLASSIFICATIONS } from "./labels";

const TEAM_SIZE = 14;
const PREDICTION_PLACES = 5;

/** Budget for positions 1-11; fixed by the game rules (GR-11). */
export const MAIN_BUDGET = 100;
export const MAIN_POSITIONS = { first: 1, last: 11 };
export const RESERVE_POSITIONS = { first: 12, last: 13 };

/**
 * What the form shows. Every field is a string, because that is what inputs work with; an empty
 * string means "not filled in".
 */
export interface EntryFormValues {
  playerName: string;
  teamName: string;
  predictedFinisherCount: string;
  /** Rider ID per team position; index 0 is position 1 */
  team: string[];
  /** Rider ID per place; index 0 is place 1 */
  predictions: Record<Classification, string[]>;
}

/** Fills the form from saved data, or creates an empty form when there is none. */
export function toFormValues(entry?: EntryData): EntryFormValues {
  const team = Array<string>(TEAM_SIZE).fill("");
  entry?.team.forEach((pick) => {
    team[pick.position - 1] = pick.riderId;
  });
  const predictions: EntryFormValues["predictions"] = {
    GENERAL: Array<string>(PREDICTION_PLACES).fill(""),
    POINTS: Array<string>(PREDICTION_PLACES).fill(""),
    MOUNTAINS: Array<string>(PREDICTION_PLACES).fill("")
  };
  entry?.predictions.forEach((prediction) => {
    predictions[prediction.classification][prediction.place - 1] = prediction.riderId;
  });
  return {
    playerName: entry?.playerName ?? "",
    teamName: entry?.teamName ?? "",
    predictedFinisherCount: entry?.predictedFinisherCount?.toString() ?? "",
    team,
    predictions
  };
}

/** Leaves out everything that has not been filled in. */
export function toEntryData(values: EntryFormValues): EntryData {
  return {
    playerName: values.playerName || undefined,
    teamName: values.teamName || undefined,
    predictedFinisherCount:
      values.predictedFinisherCount === "" ? undefined : Number(values.predictedFinisherCount),
    team: values.team
      .map((riderId, index) => ({ position: index + 1, riderId }))
      .filter((pick) => pick.riderId !== ""),
    predictions: CLASSIFICATIONS.flatMap((classification) =>
      values.predictions[classification]
        .map((riderId, index) => ({ classification, place: index + 1, riderId }))
        .filter((prediction) => prediction.riderId !== "")
    )
  };
}

export function isSameForm(a: EntryFormValues, b: EntryFormValues): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Total rider value of a range of team positions. */
export function totalValue(team: string[], riders: Rider[], positions: { first: number; last: number }): number {
  const selected = team.slice(positions.first - 1, positions.last);
  return riders
    .filter((rider) => selected.includes(rider.id))
    .reduce((total, rider) => total + rider.value, 0);
}
