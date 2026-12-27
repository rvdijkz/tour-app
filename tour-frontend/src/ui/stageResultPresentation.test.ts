import { describe, expect, it } from "vitest";
import type { AdminStageResultResponse } from "../api/types";
import {
  createEmptyStageResultForm,
  stageResultFormFromResponse,
  validateStageResultForm
} from "./stageResultPresentation";

function completeForm(): ReturnType<typeof createEmptyStageResultForm> {
  return {
    finishers: Array.from({ length: 20 }, (_, index) => String(index + 1)),
    lastFive: Array.from({ length: 5 }, (_, index) => String(index + 21)),
    jerseyLeaders: { yellow: "1", points: "2", mountains: "3", white: "4" },
    mostCombativeRaceBibNumber: "5",
    withdrawals: "26, 27"
  };
}

const currentEditionRaceBibs = new Set(Array.from({ length: 30 }, (_, index) => index + 1));

describe("stageResultPresentation", () => {
  it("builds ordered stage input using official race bib numbers", () => {
    const result = validateStageResultForm(completeForm(), currentEditionRaceBibs);

    expect(result.error).toBeNull();
    expect(result.request?.finishers[0]).toEqual({ place: 1, raceBibNumber: 1 });
    expect(result.request?.finishers[19]).toEqual({ place: 20, raceBibNumber: 20 });
    expect(result.request?.lastFive[0]).toEqual({ place: 21, raceBibNumber: 21 });
    expect(result.request?.lastFive[4]).toEqual({ place: 25, raceBibNumber: 25 });
    expect(result.request?.withdrawals).toEqual([26, 27]);
  });

  it("allows a rider to lead multiple jersey classifications and omits optional combative input", () => {
    const form = completeForm();
    form.jerseyLeaders = { yellow: "1", points: "1", mountains: "1", white: "1" };
    form.mostCombativeRaceBibNumber = "";
    form.withdrawals = "";

    const result = validateStageResultForm(form, currentEditionRaceBibs);

    expect(result.error).toBeNull();
    expect(result.request?.jerseyLeaders).toEqual({ yellow: 1, points: 1, mountains: 1, white: 1 });
    expect(result.request).not.toHaveProperty("mostCombativeRaceBibNumber");
    expect(result.request?.withdrawals).toEqual([]);
  });

  it("rejects incomplete, duplicate, overlapping, and unknown race bib input", () => {
    const incomplete = createEmptyStageResultForm();
    expect(validateStageResultForm(incomplete, currentEditionRaceBibs).error).toMatch(/20 stage finishers/);

    const duplicateFinisher = completeForm();
    duplicateFinisher.finishers[1] = duplicateFinisher.finishers[0];
    expect(validateStageResultForm(duplicateFinisher, currentEditionRaceBibs).error).toMatch(/top 20/);

    const overlappingFinisher = completeForm();
    overlappingFinisher.lastFive[0] = overlappingFinisher.finishers[0];
    expect(validateStageResultForm(overlappingFinisher, currentEditionRaceBibs).error).toMatch(/cannot contain the same rider/);

    const unknownBib = completeForm();
    unknownBib.jerseyLeaders.yellow = "999";
    expect(validateStageResultForm(unknownBib, currentEditionRaceBibs).error).toMatch(/current edition/);
  });

  it("restores saved placements by their places rather than response ordering", () => {
    const response: AdminStageResultResponse = {
      editionId: 1,
      stageNumber: 2,
      finishers: [
        { place: 2, raceBibNumber: 12 },
        { place: 1, raceBibNumber: 11 },
        ...Array.from({ length: 18 }, (_, index) => ({ place: index + 3, raceBibNumber: index + 13 }))
      ],
      lastFive: Array.from({ length: 5 }, (_, index) => ({ place: index + 21, raceBibNumber: index + 31 })),
      jerseyLeaders: { yellow: 1, points: 2, mountains: 3, white: 4 },
      mostCombativeRaceBibNumber: null,
      withdrawals: [45],
      savedAt: "2026-12-01T10:00:00Z",
      calculatedAt: null,
      state: "PENDING_CALCULATION"
    };

    const form = stageResultFormFromResponse(response);

    expect(form.finishers.slice(0, 2)).toEqual(["11", "12"]);
    expect(form.lastFive).toEqual(["31", "32", "33", "34", "35"]);
    expect(form.withdrawals).toBe("45");
  });
});

