import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { AdminStageResultResponse, RiderSummary, SaveStageResultRequest } from "../api/types";
import type { TourApiClient } from "../api/tourApiClient";
import StageResultAdmin from "./StageResultAdmin";

const riders: RiderSummary[] = Array.from({ length: 40 }, (_, index) => ({
  riderId: index + 1,
  gameRiderNumber: index + 1,
  raceBibNumber: index + 1,
  name: `Rider ${index + 1}`,
  value: 2,
  nationality: "NLD",
  withdrawn: false
}));

function savedResult(state: AdminStageResultResponse["state"]): AdminStageResultResponse {
  return {
    editionId: 1,
    stageNumber: 1,
    finishers: Array.from({ length: 20 }, (_, index) => ({ place: index + 1, raceBibNumber: index + 1 })),
    lastFive: Array.from({ length: 5 }, (_, index) => ({ place: index + 21, raceBibNumber: index + 21 })),
    jerseyLeaders: { yellow: 1, points: 2, mountains: 3, white: 4 },
    mostCombativeRaceBibNumber: null,
    withdrawals: [],
    savedAt: "2026-12-01T10:00:00Z",
    calculatedAt: state === "PUBLISHED" ? "2026-12-01T10:01:00Z" : null,
    state
  };
}

function renderStageAdmin(
  currentStage: number,
  apiClient: Partial<TourApiClient>
): void {
  render(
    <StageResultAdmin
      editionId={1}
      currentStage={currentStage}
      riders={riders}
      apiClient={apiClient as TourApiClient}
      onStagePublished={vi.fn()}
    />
  );
}

afterEach(() => cleanup());

describe("StageResultAdmin", () => {
  it("offers stage 1 for a stage-zero edition and loads its saved input", async () => {
    const getAdminStageResult = vi.fn().mockResolvedValue(savedResult("PENDING_CALCULATION"));

    renderStageAdmin(0, { getAdminStageResult });

    expect(await screen.findByText(/Stage 1 input is saved and pending calculation/)).toBeDefined();
    expect(getAdminStageResult).toHaveBeenCalledWith(1, 1);
    expect((screen.getByLabelText("Stage input") as HTMLSelectElement).value).toBe("1");
    expect((screen.getByLabelText("Place 1") as HTMLSelectElement).value).toBe("1");
    expect(screen.getByRole("button", { name: "Retry calculation" })).toBeDefined();
  });

  it("offers stage 1 for a stage-zero edition with no saved result", async () => {
    const getAdminStageResult = vi.fn().mockRejectedValue(new Error("API request failed: 404 Not Found"));

    renderStageAdmin(0, { getAdminStageResult });

    await waitFor(() => expect(getAdminStageResult).toHaveBeenCalledWith(1, 1));
    expect(await screen.findByRole("option", { name: "Stage 1 (next)" })).toBeDefined();
    expect((screen.getByLabelText("Stage input") as HTMLSelectElement).value).toBe("1");
    expect(screen.getByRole("button", { name: "Save and calculate" })).toHaveProperty("disabled", false);
  });

  it("retries the saved pending input without resaving it", async () => {
    const pending = savedResult("PENDING_CALCULATION");
    const getAdminStageResult = vi.fn(async (_editionId: number, stage: number) => {
      if (stage === 1) return pending;
      throw new Error("API request failed: 404 Not Found");
    });
    const calculateStage = vi.fn().mockResolvedValue({ editionId: 1, stageNumber: 1, status: "SUCCESS" });
    const saveStageResult = vi.fn();
    const correctStageResult = vi.fn();

    renderStageAdmin(2, { getAdminStageResult, calculateStage, saveStageResult, correctStageResult });

    expect(await screen.findByText(/Stage 1 input is saved and pending calculation/)).toBeDefined();
    expect((screen.getByLabelText("Place 1") as HTMLSelectElement).value).toBe("1");
    fireEvent.click(screen.getByRole("button", { name: "Retry calculation" }));

    await waitFor(() => expect(calculateStage).toHaveBeenCalledWith(1, 1));
    expect(saveStageResult).not.toHaveBeenCalled();
    expect(correctStageResult).not.toHaveBeenCalled();
    expect(await screen.findByRole("option", { name: "Stage 2 (next)" })).toBeDefined();
  });

  it("saves complete new input and automatically calculates it", async () => {
    const publishedPreviousStage = savedResult("PUBLISHED");
    const getAdminStageResult = vi.fn(async (_editionId: number, stage: number) => {
      if (stage === 1) return publishedPreviousStage;
      throw new Error("API request failed: 404 Not Found");
    });
    const saveStageResult = vi.fn(async (_editionId: number, stage: number, request: SaveStageResultRequest) => ({
      ...request,
      withdrawals: request.withdrawals ?? [],
      editionId: 1,
      stageNumber: stage,
      savedAt: "2026-12-02T10:00:00Z",
      calculatedAt: null,
      state: "PENDING_CALCULATION" as const
    }));
    const calculateStage = vi.fn().mockResolvedValue({ editionId: 1, stageNumber: 2, status: "SUCCESS" });

    renderStageAdmin(2, { getAdminStageResult, saveStageResult, calculateStage });
    await screen.findByLabelText("Place 1");

    for (let place = 1; place <= 20; place += 1) {
      fireEvent.change(screen.getByLabelText(`Place ${place}`), { target: { value: String(place) } });
    }
    for (let place = 21; place <= 25; place += 1) {
      fireEvent.change(screen.getByLabelText(`Place ${place}`), { target: { value: String(place) } });
    }
    for (const [label, bib] of [["Yellow jersey", "1"], ["Green jersey", "2"], ["Polka-dot jersey", "3"], ["White jersey", "4"]]) {
      fireEvent.change(screen.getByLabelText(label), { target: { value: bib } });
    }

    fireEvent.click(screen.getByRole("button", { name: "Save and calculate" }));

    await waitFor(() => expect(saveStageResult).toHaveBeenCalledTimes(1));
    expect(saveStageResult).toHaveBeenCalledWith(1, 2, expect.objectContaining({
      finishers: expect.arrayContaining([{ place: 1, raceBibNumber: 1 }, { place: 20, raceBibNumber: 20 }]),
      lastFive: expect.arrayContaining([{ place: 21, raceBibNumber: 21 }, { place: 25, raceBibNumber: 25 }]),
      withdrawals: []
    }));
    await waitFor(() => expect(calculateStage).toHaveBeenCalledWith(1, 2));
    expect(await screen.findByText("Stage 2 calculated and published.")).toBeDefined();
  });

  it("saves a correction before calculating and retries the persisted correction after failure", async () => {
    const published = savedResult("PUBLISHED");
    const getAdminStageResult = vi.fn(async (_editionId: number, stage: number) => {
      if (stage === 1) return published;
      throw new Error("API request failed: 404 Not Found");
    });
    const correctStageResult = vi.fn(async (_editionId: number, stage: number, request: SaveStageResultRequest) => ({
      ...request,
      withdrawals: request.withdrawals ?? [],
      editionId: 1,
      stageNumber: stage,
      savedAt: "2026-12-02T10:00:00Z",
      calculatedAt: null,
      state: "PENDING_CALCULATION" as const
    }));
    const calculateStage = vi.fn()
      .mockRejectedValueOnce(new Error("calculation unavailable"))
      .mockResolvedValueOnce({ editionId: 1, stageNumber: 1, status: "SUCCESS" });

    renderStageAdmin(2, { getAdminStageResult, correctStageResult, calculateStage });
    await screen.findByRole("option", { name: "Stage 1 (latest saved)" });
    fireEvent.change(screen.getByLabelText("Stage input"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Place 1"), { target: { value: "26" } });
    fireEvent.click(screen.getByRole("button", { name: "Save and calculate" }));

    expect(await screen.findByText(/Input saved, but calculation failed/)).toBeDefined();
    expect(correctStageResult).toHaveBeenCalledWith(1, 1, expect.objectContaining({
      finishers: expect.arrayContaining([{ place: 1, raceBibNumber: 26 }])
    }));
    expect(calculateStage).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Retry calculation" }));
    await waitFor(() => expect(calculateStage).toHaveBeenCalledTimes(2));
    expect(correctStageResult).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("Stage 1 calculated and published.")).toBeDefined();
  });
});




