import type { AdminStageResultResponse, SaveStageResultRequest } from "../api/types";

export const STAGE_RESULT_FINISHER_COUNT = 20;
export const STAGE_RESULT_LAST_FIVE_COUNT = 5;
export const FIRST_LAST_FIVE_PLACE = STAGE_RESULT_FINISHER_COUNT + 1;

export type JerseyLeaderField = "yellow" | "points" | "mountains" | "white";

export interface StageResultForm {
  finishers: string[];
  lastFive: string[];
  jerseyLeaders: Record<JerseyLeaderField, string>;
  mostCombativeRaceBibNumber: string;
  withdrawals: string;
}

export interface StageResultValidation {
  request: SaveStageResultRequest | null;
  error: string | null;
}

export const JERSEY_LEADER_FIELDS: { field: JerseyLeaderField; label: string }[] = [
  { field: "yellow", label: "Yellow jersey" },
  { field: "points", label: "Green jersey" },
  { field: "mountains", label: "Polka-dot jersey" },
  { field: "white", label: "White jersey" }
];

export function createEmptyStageResultForm(): StageResultForm {
  return {
    finishers: Array(STAGE_RESULT_FINISHER_COUNT).fill(""),
    lastFive: Array(STAGE_RESULT_LAST_FIVE_COUNT).fill(""),
    jerseyLeaders: { yellow: "", points: "", mountains: "", white: "" },
    mostCombativeRaceBibNumber: "",
    withdrawals: ""
  };
}

export function stageResultFormFromResponse(response: AdminStageResultResponse): StageResultForm {
  const form = createEmptyStageResultForm();
  response.finishers.forEach(({ place, raceBibNumber }) => {
    if (place >= 1 && place <= STAGE_RESULT_FINISHER_COUNT) {
      form.finishers[place - 1] = String(raceBibNumber);
    }
  });
  response.lastFive.forEach(({ place, raceBibNumber }) => {
    const index = place - FIRST_LAST_FIVE_PLACE;
    if (index >= 0 && index < STAGE_RESULT_LAST_FIVE_COUNT) {
      form.lastFive[index] = String(raceBibNumber);
    }
  });
  form.jerseyLeaders = {
    yellow: String(response.jerseyLeaders.yellow),
    points: String(response.jerseyLeaders.points),
    mountains: String(response.jerseyLeaders.mountains),
    white: String(response.jerseyLeaders.white)
  };
  form.mostCombativeRaceBibNumber = response.mostCombativeRaceBibNumber == null
    ? ""
    : String(response.mostCombativeRaceBibNumber);
  form.withdrawals = response.withdrawals.join(", ");
  return form;
}

function parseRaceBib(value: string): number | null {
  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) return null;
  const raceBibNumber = Number(normalized);
  return Number.isSafeInteger(raceBibNumber) && raceBibNumber > 0 ? raceBibNumber : null;
}

function parseRaceBibList(value: string): number[] | null {
  if (value.trim() === "") return [];
  const parts = value.split(",").map((part) => part.trim());
  const raceBibs = parts.map(parseRaceBib);
  return raceBibs.some((raceBib) => raceBib === null) ? null : raceBibs as number[];
}

function containsDuplicates(values: number[]): boolean {
  return new Set(values).size !== values.length;
}

export function validateStageResultForm(
  form: StageResultForm,
  availableRaceBibs: ReadonlySet<number>
): StageResultValidation {
  if (form.finishers.length !== STAGE_RESULT_FINISHER_COUNT || form.finishers.some((value) => value === "")) {
    return { request: null, error: "Enter an official race bib for each of the 20 stage finishers." };
  }
  if (form.lastFive.length !== STAGE_RESULT_LAST_FIVE_COUNT || form.lastFive.some((value) => value === "")) {
    return { request: null, error: "Enter an official race bib for each of the last five finishers." };
  }

  const finishers = form.finishers.map(parseRaceBib);
  const lastFive = form.lastFive.map(parseRaceBib);
  if (finishers.some((raceBib) => raceBib === null) || lastFive.some((raceBib) => raceBib === null)) {
    return { request: null, error: "Race bib numbers must be positive whole numbers." };
  }
  const finisherRaceBibs = finishers as number[];
  const lastFiveRaceBibs = lastFive as number[];
  if (containsDuplicates(finisherRaceBibs)) {
    return { request: null, error: "A rider can only appear once in the top 20." };
  }
  if (containsDuplicates(lastFiveRaceBibs)) {
    return { request: null, error: "A rider can only appear once in the last-five list." };
  }
  if (lastFiveRaceBibs.some((raceBib) => finisherRaceBibs.includes(raceBib))) {
    return { request: null, error: "The top 20 and last-five lists cannot contain the same rider." };
  }

  const jerseyLeaders = {} as Record<JerseyLeaderField, number>;
  for (const { field, label } of JERSEY_LEADER_FIELDS) {
    const raceBib = parseRaceBib(form.jerseyLeaders[field]);
    if (raceBib === null) {
      return { request: null, error: `Select a race bib for the ${label.toLowerCase()} leader.` };
    }
    jerseyLeaders[field] = raceBib;
  }

  let mostCombativeRaceBibNumber: number | undefined;
  if (form.mostCombativeRaceBibNumber !== "") {
    const parsedRaceBib = parseRaceBib(form.mostCombativeRaceBibNumber);
    if (parsedRaceBib === null) {
      return { request: null, error: "Most-combative race bib must be a positive whole number." };
    }
    mostCombativeRaceBibNumber = parsedRaceBib;
  }

  const withdrawals = parseRaceBibList(form.withdrawals);
  if (withdrawals === null) {
    return { request: null, error: "Enter withdrawals as comma-separated positive whole-number race bibs." };
  }
  if (containsDuplicates(withdrawals)) {
    return { request: null, error: "Each withdrawn rider can only be listed once." };
  }

  const allRaceBibs = [
    ...finisherRaceBibs,
    ...lastFiveRaceBibs,
    ...Object.values(jerseyLeaders),
    ...(mostCombativeRaceBibNumber === undefined ? [] : [mostCombativeRaceBibNumber]),
    ...withdrawals
  ];
  if (allRaceBibs.some((raceBib) => !availableRaceBibs.has(raceBib))) {
    return { request: null, error: "Every race bib must identify a rider in the current edition." };
  }

  return {
    request: {
      finishers: finisherRaceBibs.map((raceBibNumber, index) => ({ place: index + 1, raceBibNumber })),
      lastFive: lastFiveRaceBibs.map((raceBibNumber, index) => ({
        place: FIRST_LAST_FIVE_PLACE + index,
        raceBibNumber
      })),
      jerseyLeaders,
      ...(mostCombativeRaceBibNumber === undefined ? {} : { mostCombativeRaceBibNumber }),
      withdrawals
    },
    error: null
  };
}



