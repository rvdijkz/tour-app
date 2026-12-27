import { describe, expect, it, vi } from "vitest";
import { TourApiClient } from "./tourApiClient";
import type { HttpClient } from "./httpClient";

describe("TourApiClient", () => {
  it("loads and updates the current account profile", async () => {
    const profile = { playerId: 1, username: "player1", displayName: "Player One" };
    const request = vi.fn().mockResolvedValue(profile);
    const client = new TourApiClient({ request } as unknown as HttpClient);
    expect(await client.getCurrentPlayerProfile()).toEqual(profile);
    expect(request).toHaveBeenLastCalledWith("/players/current/profile");
    expect(await client.updateCurrentPlayerProfile({ displayName: "Player One" })).toEqual(profile);
    expect(request).toHaveBeenLastCalledWith("/players/current/profile", {
      method: "PATCH", body: { displayName: "Player One" }
    });
  });

  it("calls current-edition endpoint", async () => {
    const request = vi.fn().mockResolvedValue({
      editionId: 1,
      year: 2026,
      entryDeadline: "2026-07-01T18:00:00Z",
      reserveBudget: 20,
      requiredNationality: "NLD",
      currentStage: 5,
      doublePointsStages: [5, 12]
    });

    const client = new TourApiClient({ request } as unknown as HttpClient);

    await client.getCurrentEdition();

    expect(request).toHaveBeenCalledWith("/editions/current");
  });

  it("calls edition browsing and published-data endpoints", async () => {
    const request = vi.fn().mockResolvedValue({});
    const client = new TourApiClient({ request } as unknown as HttpClient);
    await client.listEditions();
    await client.getEdition(7);
    await client.getSubmittedEntry(7, 4);
    await client.getPublishedStageResult(7, 21);
    await client.getPublishedFinalResults(7);
    expect(request.mock.calls.map(([path]) => path)).toEqual([
      "/editions", "/editions/7", "/editions/7/entries/4/submitted",
      "/editions/7/stages/21/results", "/editions/7/final-results"
    ]);
  });

  it("calls standings endpoint for the given edition", async () => {
    const request = vi.fn().mockResolvedValue({
      editionId: 1,
      stage: 5,
      standings: []
    });

    const client = new TourApiClient({ request } as unknown as HttpClient);

    await client.getStandings(1);

    expect(request).toHaveBeenCalledWith("/editions/1/standings");
  });

  it("calls rider list endpoint for the given edition", async () => {
    const request = vi.fn().mockResolvedValue({
      editionId: 1,
      riders: []
    });

    const client = new TourApiClient({ request } as unknown as HttpClient);

    await client.listRiders(1);

    expect(request).toHaveBeenCalledWith("/editions/1/riders");
  });

  it("calls player standing detail endpoint for edition and player", async () => {
    const request = vi.fn().mockResolvedValue({
      editionId: 1,
      stage: 5,
      player: {
        rank: 1,
        playerId: 2,
        playerName: "Alice",
        teamName: "Alpha",
        totalPoints: 120
      },
      stageHistory: []
    });

    const client = new TourApiClient({ request } as unknown as HttpClient);

    await client.getPlayerStandingDetail(1, 2);

    expect(request).toHaveBeenCalledWith("/editions/1/standings/2");
  });

  it("calls player entry endpoints for get, draft save, and submit", async () => {
    const request = vi.fn().mockResolvedValue({
      editionId: 1,
      playerId: 2,
      status: "DRAFT",
      teamName: "My Team",
      riderIds: [101],
      finisherCountPrediction: 142,
      submittedAt: null
    });

    const client = new TourApiClient({ request } as unknown as HttpClient);

    await client.getCurrentEntry(1);
    await client.saveEntryDraft(1, { teamName: "My Team", riderIds: [101], finisherCountPrediction: 142 });
    await client.submitEntry(1);

    expect(request).toHaveBeenNthCalledWith(1, "/editions/1/entries/current");
    expect(request).toHaveBeenNthCalledWith(2, "/editions/1/entries/draft", {
      method: "PUT",
      body: { teamName: "My Team", riderIds: [101], finisherCountPrediction: 142 }
    });
    expect(request).toHaveBeenNthCalledWith(3, "/editions/1/entries/submit", {
      method: "POST"
    });
  });

  it("calls current predictions endpoint for the given edition", async () => {
    const request = vi.fn().mockResolvedValue({
      editionId: 1,
      playerId: 2,
      predictions: []
    });

    const client = new TourApiClient({ request } as unknown as HttpClient);

    await client.getCurrentPredictions(1);

    expect(request).toHaveBeenCalledWith("/editions/1/predictions/current");
  });

  it("calls save predictions endpoint for the given edition", async () => {
    const request = vi.fn().mockResolvedValue({
      editionId: 1,
      playerId: 2,
      predictions: []
    });

    const client = new TourApiClient({ request } as unknown as HttpClient);

    await client.savePredictions(1, {
      predictions: [
        {
          classification: "GENERAL",
          riderIds: [1, 2, 3, 4, 5]
        }
      ]
    });

    expect(request).toHaveBeenCalledWith("/editions/1/predictions", {
      method: "PUT",
      body: {
        predictions: [
          {
            classification: "GENERAL",
            riderIds: [1, 2, 3, 4, 5]
          }
        ]
      }
    });
  });

  it("calls create edition admin endpoint", async () => {
    const request = vi.fn().mockResolvedValue({
      editionId: 2,
      year: 2027,
      createdAt: "2026-10-24T12:00:00Z"
    });

    const client = new TourApiClient({ request } as unknown as HttpClient);

    await client.createEdition({ year: 2027 });

    expect(request).toHaveBeenCalledWith("/admin/editions", {
      method: "POST",
      body: { year: 2027 }
    });
  });

  it("uploads a rider workbook to the selected edition", async () => {
    const request = vi.fn().mockResolvedValue({ status: "ACCEPTED", rowsProcessed: 1 });
    const client = new TourApiClient({ request } as unknown as HttpClient);
    const file = new File(["workbook"], "riders.xlsx");
    await client.importRiders(7, file);
    const [path, options] = request.mock.calls[0] as [string, { method: string; body: FormData }];
    expect(path).toBe("/admin/editions/7/riders/import");
    expect(options.method).toBe("POST");
    expect(options.body.get("file")).toBe(file);
  });

  it("calls update deadline admin endpoint", async () => {
    const request = vi.fn().mockResolvedValue({ editionId: 1, entryDeadline: "2026-12-31T12:00:00Z", reopenAllowed: true });
    const client = new TourApiClient({ request } as unknown as HttpClient);

    await client.updateEditionDeadline(1, { entryDeadline: "2026-12-31T12:00:00Z" });

    expect(request).toHaveBeenCalledWith("/admin/editions/1/deadline", {
      method: "PATCH",
      body: { entryDeadline: "2026-12-31T12:00:00Z" }
    });
  });

  it("calls update reserve budget, nationality, and double-points endpoints", async () => {
    const request = vi.fn().mockResolvedValue({});
    const client = new TourApiClient({ request } as unknown as HttpClient);

    await client.updateReserveBudget(1, { reserveBudget: 25 });
    await client.updateRequiredNationality(1, { requiredNationality: "NLD" });
    await client.updateDoublePointsStages(1, { doublePointsStages: [5, 12] });

    expect(request).toHaveBeenNthCalledWith(1, "/admin/editions/1/reserve-budget", {
      method: "PATCH",
      body: { reserveBudget: 25 }
    });
    expect(request).toHaveBeenNthCalledWith(2, "/admin/editions/1/required-nationality", {
      method: "PATCH",
      body: { requiredNationality: "NLD" }
    });
    expect(request).toHaveBeenNthCalledWith(3, "/admin/editions/1/double-points-stages", {
      method: "PATCH",
      body: { doublePointsStages: [5, 12] }
    });
  });

  it("calls stage-result read, save, correction, and calculation endpoints", async () => {
    const request = vi.fn().mockResolvedValue({});
    const client = new TourApiClient({ request } as unknown as HttpClient);
    const stageRequest = {
      finishers: [{ place: 1, raceBibNumber: 11 }],
      lastFive: [{ place: 21, raceBibNumber: 31 }],
      jerseyLeaders: { yellow: 11, points: 12, mountains: 13, white: 14 },
      withdrawals: []
    };

    await client.getAdminStageResult(7, 3);
    await client.saveStageResult(7, 3, stageRequest);
    await client.correctStageResult(7, 3, stageRequest);
    await client.calculateStage(7, 3);

    const resultsPath = "/admin/editions/7/stages/3/results";
    expect(request).toHaveBeenNthCalledWith(1, resultsPath);
    expect(request).toHaveBeenNthCalledWith(2, resultsPath, { method: "PUT", body: stageRequest });
    expect(request).toHaveBeenNthCalledWith(3, resultsPath, { method: "PATCH", body: stageRequest });
    expect(request).toHaveBeenNthCalledWith(4, "/admin/editions/7/stages/3/calculate", { method: "POST" });
  });
});


