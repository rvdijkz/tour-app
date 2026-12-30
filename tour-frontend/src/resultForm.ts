/** Conversion between the result forms and the API, without any React code. */
import type { FinalResults, Rider, StageInput } from "./api/types";

const TOP_SIZE = 20;
const LAST_SIZE = 5;
const FINAL_TOP_SIZE = 5;

/** Rider names by official race number. */
export type RiderNames = Map<number, string>;

export function toRiderNames(riders: Rider[]): RiderNames {
  return new Map(riders.map((rider) => [rider.raceBibNumber, rider.name]));
}

/** Race numbers as typed, so an empty string means "not filled in". */
export interface StageFormValues {
  finishers: string[];
  lastFinishers: string[];
  yellowJersey: string;
  greenJersey: string;
  polkaDotJersey: string;
  whiteJersey: string;
  mostCombative: string;
  /** Several numbers in one field, separated by spaces or commas */
  withdrawals: string;
}

export function toStageForm(input?: StageInput): StageFormValues {
  return {
    finishers: toTexts(input?.finishers, TOP_SIZE),
    lastFinishers: toTexts(input?.lastFinishers, LAST_SIZE),
    yellowJersey: toText(input?.yellowJersey),
    greenJersey: toText(input?.greenJersey),
    polkaDotJersey: toText(input?.polkaDotJersey),
    whiteJersey: toText(input?.whiteJersey),
    mostCombative: toText(input?.mostCombative),
    withdrawals: input?.withdrawals.join(", ") ?? ""
  };
}

export function toStageInput(values: StageFormValues): StageInput {
  return {
    finishers: values.finishers.map(Number),
    lastFinishers: values.lastFinishers.map(Number),
    yellowJersey: Number(values.yellowJersey),
    greenJersey: Number(values.greenJersey),
    polkaDotJersey: Number(values.polkaDotJersey),
    whiteJersey: Number(values.whiteJersey),
    mostCombative: values.mostCombative === "" ? undefined : Number(values.mostCombative),
    withdrawals: splitNumbers(values.withdrawals)
  };
}

export interface FinalFormValues {
  general: string[];
  points: string[];
  mountains: string[];
  finisherCount: string;
}

export function toFinalForm(results?: FinalResults): FinalFormValues {
  return {
    general: toTexts(results?.general, FINAL_TOP_SIZE),
    points: toTexts(results?.points, FINAL_TOP_SIZE),
    mountains: toTexts(results?.mountains, FINAL_TOP_SIZE),
    finisherCount: toText(results?.finisherCount)
  };
}

export function toFinalResults(values: FinalFormValues): FinalResults {
  return {
    general: values.general.map(Number),
    points: values.points.map(Number),
    mountains: values.mountains.map(Number),
    finisherCount: Number(values.finisherCount)
  };
}

export function splitNumbers(text: string): number[] {
  return text
    .split(/[\s,;]+/)
    .filter((part) => part !== "")
    .map(Number);
}

function toText(number?: number): string {
  return number?.toString() ?? "";
}

function toTexts(numbers: number[] | undefined, length: number): string[] {
  return Array.from({ length }, (_, index) => toText(numbers?.[index]));
}
