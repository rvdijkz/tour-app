import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "./App";
import { TourApiClient } from "./api/tourApiClient";
import type { RiderSummary } from "./api/types";

function renderAdminView(): void {
  window.history.replaceState(null, "", "/?view=admin");
  render(<App />);
}

function renderEntryView(): void {
  window.history.replaceState(null, "", "/?view=entry");
  render(<App />);
}

async function loadAdminContext(editionId: number): Promise<void> {
  vi.spyOn(TourApiClient.prototype, "getCurrentEdition").mockResolvedValue({
    editionId, year: 2027, isActive: true, entryDeadline: "2027-07-01T12:00:00Z",
    reserveBudget: 20, requiredNationality: "FRA", currentStage: 1, doublePointsStages: [5, 12]
  });
  renderAdminView();
  fireEvent.click(screen.getByRole("button", { name: "Load Admin Context" }));
  await screen.findByText("2027 (active)");
}

function getInputByLabel(labelText: string): HTMLInputElement {
  return screen.getByLabelText(labelText, { selector: "input" }) as HTMLInputElement;
}

function setInputValue(labelText: string, value: string): void {
  const input = getInputByLabel(labelText);
  fireEvent.change(input, { target: { value } });
}

function openAvailableRiders(position?: number): HTMLElement {
  const positionButton = position === undefined
    ? screen.getAllByRole("button", { name: /^Select position / }).find((button) => button.getAttribute("aria-pressed") === "true")
    : screen.getByRole("button", { name: `Select position ${position}` });
  if (positionButton === undefined) throw new Error("No active team position was found.");
  fireEvent.click(positionButton);
  return screen.getByRole("dialog", { name: "Available riders" });
}

function selectPredictionRider(classification: string, place: number, riderName: string, action = "Add", searchQuery?: string): void {
  fireEvent.click(screen.getByRole("button", { name: `Select ${classification} place ${place}` }));
  const dialog = screen.getByRole("dialog", { name: "Choose prediction rider" });
  if (searchQuery !== undefined) setInputValue("Find rider for prediction", searchQuery);
  const choices = within(dialog).getByRole("list", { name: "Prediction rider choices" });
  const rider = within(choices).getByText(new RegExp(riderName)).closest("li");
  expect(rider).not.toBeNull();
  fireEvent.click(within(rider as HTMLElement).getByRole("button", { name: action }));
  expect(screen.queryByRole("dialog", { name: "Choose prediction rider" })).toBeNull();
}

function mockPlayerEntryContext(riders: RiderSummary[], reserveBudget: number): void {
  vi.spyOn(TourApiClient.prototype, "getCurrentEdition").mockResolvedValue({
    editionId: 1,
    year: 2027,
    isActive: true,
    entryDeadline: "2027-07-01T12:00:00Z",
    reserveBudget,
    requiredNationality: "FRA",
    currentStage: 0,
    doublePointsStages: [5, 12]
  });
  vi.spyOn(TourApiClient.prototype, "listRiders").mockResolvedValue({ editionId: 1, riders });
  vi.spyOn(TourApiClient.prototype, "getCurrentEntry").mockRejectedValue(new Error("API request failed: 404 Not Found"));
  vi.spyOn(TourApiClient.prototype, "getCurrentPredictions").mockResolvedValue({
    editionId: 1,
    playerId: 101,
    predictions: []
  });
}

describe("App admin MVP flows", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(TourApiClient.prototype, "listEditions").mockResolvedValue({ editions: [] });
    vi.spyOn(TourApiClient.prototype, "listRiders").mockResolvedValue({ editionId: 1, riders: [] });
    window.localStorage.clear();
    window.history.replaceState(null, "", "/");
  });

  afterEach(() => {
    cleanup();
  });

  it("shows a validation message for invalid create edition year", async () => {
    const createEditionSpy = vi.spyOn(TourApiClient.prototype, "createEdition");

    renderAdminView();

    setInputValue("Edition year", "2019");
    fireEvent.click(screen.getByRole("button", { name: "Create edition" }));

    expect(createEditionSpy).not.toHaveBeenCalled();
    const validationMessage = await screen.findByText("Edition year must be an integer from 2020 onward.");
    const createEditionButton = screen.getByRole("button", { name: "Create edition" });
    const createEditionCard = screen.getByRole("heading", { name: "Create edition" }).closest("section");
    expect(createEditionCard).not.toBeNull();
    expect(within(createEditionCard as HTMLElement).getByText(validationMessage.textContent ?? "")).toBeDefined();
    expect(validationMessage.getAttribute("id")).toBe("admin-feedback-createEdition");
    expect(createEditionButton.getAttribute("aria-describedby")).toContain("admin-feedback-createEdition");
  });

  it("creates an edition and loads its active configuration", async () => {
    vi.spyOn(TourApiClient.prototype, "createEdition").mockResolvedValue({
      editionId: 11,
      year: 2028,
      createdAt: "2026-11-22T09:00:00Z"
    });
    vi.spyOn(TourApiClient.prototype, "getCurrentEdition").mockResolvedValue({
      editionId: 11, year: 2028, isActive: true, entryDeadline: null,
      reserveBudget: 20, requiredNationality: "FRA", currentStage: 1, doublePointsStages: []
    });

    renderAdminView();

    setInputValue("Edition year", "2028");
    fireEvent.click(screen.getByRole("button", { name: "Create edition" }));

    expect(await screen.findByText("Edition 2028 created and active.")).toBeDefined();
    expect(screen.getByText("2028 (active)")).toBeDefined();
    expect(screen.getByText("Not set")).toBeDefined();
    expect(screen.queryByLabelText("Edition id")).toBeNull();
  });

  it("shows loading state while create edition request is in flight", async () => {
    let resolveCreateEdition!: (value: {
      editionId: number;
      year: number;
      createdAt: string;
    }) => void;

    vi.spyOn(TourApiClient.prototype, "createEdition").mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveCreateEdition = resolve;
        })
    );

    renderAdminView();

    setInputValue("Edition year", "2029");
    const createEditionButton = screen.getByRole("button", { name: "Create edition" });
    fireEvent.click(createEditionButton);

    await waitFor(() => {
      expect(createEditionButton.textContent).toBe("Saving...");
      expect(createEditionButton).toHaveProperty("disabled", true);
    });

    expect(screen.getAllByRole("button", { name: "Saving..." })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Save reserve budget" })).toBeNull();

    resolveCreateEdition({
      editionId: 12,
      year: 2029,
      createdAt: "2026-11-22T10:00:00Z"
    });

    expect(await screen.findByText("Edition 2029 created and active.")).toBeDefined();
  });

  it("loads admin context and pre-fills editable fields from current edition", async () => {
    const getCurrentEditionSpy = vi
      .spyOn(TourApiClient.prototype, "getCurrentEdition")
      .mockResolvedValueOnce({
        editionId: 9,
        year: 2027,
        isActive: true,
        entryDeadline: "2027-06-01T12:34:00Z",
        reserveBudget: 18,
        requiredNationality: "FRA",
        currentStage: 4,
        doublePointsStages: [4, 9]
      })
      .mockResolvedValueOnce({
        editionId: 9,
        year: 2027,
        isActive: true,
        entryDeadline: "2027-06-02T12:34:00Z",
        reserveBudget: 21,
        requiredNationality: "ESP",
        currentStage: 5,
        doublePointsStages: [5, 10]
      });

    renderAdminView();

    fireEvent.click(screen.getByRole("button", { name: "Load Admin Context" }));

    await waitFor(() => {
      expect(getCurrentEditionSpy).toHaveBeenCalledTimes(1);
      expect(getInputByLabel("Reserve budget").value).toBe("18");
      expect(getInputByLabel("3-letter code").value).toBe("FRA");
      expect(getInputByLabel("Comma-separated stages").value).toBe("4,9");
      expect(getInputByLabel("Deadline (local)").value).not.toBe("");
      expect(screen.getByRole("button", { name: "Save reserve budget" })).toHaveProperty("disabled", true);
      expect(screen.getByRole("button", { name: "Save reserve budget" }).getAttribute("aria-describedby")).toContain(
        "admin-hint-reserveBudget"
      );
      expect(screen.getByRole("region", { name: "Create edition" })).toBeDefined();
      expect(screen.getByRole("region", { name: "Reserve budget" })).toBeDefined();
    });

    expect(screen.getAllByText("No changes to save.")).toHaveLength(4);

    expect(screen.getByText("Edition 2027 - Stage 4")).toBeDefined();
    expect(screen.getByText("2027 (active)")).toBeDefined();
    expect(screen.getByText("4, 9")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Reset reserve budget" })).toBeNull();

    setInputValue("Reserve budget", "19");
    expect(screen.getByRole("button", { name: "Save reserve budget" })).toHaveProperty("disabled", false);
    expect(screen.getByRole("button", { name: "Save reserve budget" }).getAttribute("aria-describedby")).toBeNull();
    const reserveBudgetCard = screen.getByRole("heading", { name: "Reserve budget" }).closest("section");
    expect(reserveBudgetCard).not.toBeNull();
    expect(within(reserveBudgetCard as HTMLElement).queryByText("No changes to save.")).toBeNull();
    expect(screen.getByRole("button", { name: "Reset reserve budget" })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Reset reserve budget" }));
    expect(getInputByLabel("Reserve budget").value).toBe("18");
    expect(screen.getByRole("button", { name: "Save reserve budget" })).toHaveProperty("disabled", true);
    expect(within(reserveBudgetCard as HTMLElement).getByText("No changes to save.")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Reset reserve budget" })).toBeNull();

    setInputValue("Comma-separated stages", "9,4");
    expect(screen.queryByRole("button", { name: "Reset stages" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Refresh context" }));

    await waitFor(() => {
      expect(getCurrentEditionSpy).toHaveBeenCalledTimes(2);
      expect(screen.getByText("Edition 2027 - Stage 5")).toBeDefined();
      expect(getInputByLabel("Reserve budget").value).toBe("21");
      expect(getInputByLabel("3-letter code").value).toBe("ESP");
      expect(getInputByLabel("Comma-separated stages").value).toBe("5,10");
    });
  });

  it("normalizes required nationality payload to trimmed uppercase code", async () => {
    const requiredNationalitySpy = vi.spyOn(TourApiClient.prototype, "updateRequiredNationality").mockResolvedValue({
      editionId: 7,
      requiredNationality: "BEL",
      locked: false
    });

    await loadAdminContext(7);
    setInputValue("3-letter code", " bel ");
    fireEvent.click(screen.getByRole("button", { name: "Save required nationality" }));

    await waitFor(() => {
      expect(requiredNationalitySpy).toHaveBeenCalledWith(7, { requiredNationality: "BEL" });
    });
    expect(await screen.findByText("Required nationality set to BEL for edition 7.")).toBeDefined();
    expect(getInputByLabel("3-letter code").value).toBe("BEL");
  });

  it("normalizes double points stages payload by deduplicating and sorting", async () => {
    const stagesSpy = vi.spyOn(TourApiClient.prototype, "updateDoublePointsStages").mockResolvedValue({
      editionId: 5,
      doublePointsStages: [1, 3, 12],
      locked: false
    });

    await loadAdminContext(5);
    setInputValue("Comma-separated stages", "12, 3, 12, 1");
    fireEvent.click(screen.getByRole("button", { name: "Save double points stages" }));

    await waitFor(() => {
      expect(stagesSpy).toHaveBeenCalledWith(5, { doublePointsStages: [1, 3, 12] });
    });
    expect(await screen.findByText("Double points stages updated for edition 5.")).toBeDefined();
    expect(getInputByLabel("Comma-separated stages").value).toBe("1,3,12");
  });

  it("does not offer edition writes before an active context is loaded", async () => {
    const reserveBudgetSpy = vi.spyOn(TourApiClient.prototype, "updateReserveBudget");

    renderAdminView();

    expect(reserveBudgetSpy).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Save reserve budget" })).toBeNull();
  });

  it("shows API error message for failed reserve budget update", async () => {
    vi.spyOn(TourApiClient.prototype, "updateReserveBudget").mockRejectedValue(new Error("backend unavailable"));

    await loadAdminContext(3);
    setInputValue("Reserve budget", "42");
    fireEvent.click(screen.getByRole("button", { name: "Save reserve budget" }));

    const failureMessage = await screen.findByText("Update reserve budget failed: backend unavailable");
    const reserveBudgetCard = screen.getByRole("heading", { name: "Reserve budget" }).closest("section");
    const createEditionCard = screen.getByRole("heading", { name: "Create edition" }).closest("section");
    expect(reserveBudgetCard).not.toBeNull();
    expect(createEditionCard).not.toBeNull();
    expect(within(reserveBudgetCard as HTMLElement).getByText(failureMessage.textContent ?? "")).toBeDefined();
    expect(within(createEditionCard as HTMLElement).queryByText("Update reserve budget failed: backend unavailable")).toBeNull();
    expect(failureMessage.getAttribute("role")).toBe("status");
    expect(failureMessage.getAttribute("aria-live")).toBe("polite");
    expect(failureMessage.getAttribute("id")).toBe("admin-feedback-reserveBudget");
    expect(screen.getByRole("button", { name: "Save reserve budget" }).getAttribute("aria-describedby")).toContain(
      "admin-feedback-reserveBudget"
    );
  });

  it("auto-clears success feedback messages after a short timeout", async () => {
    vi.spyOn(TourApiClient.prototype, "createEdition").mockResolvedValue({
      editionId: 15,
      year: 2030,
      createdAt: "2026-11-22T11:00:00Z"
    });

    renderAdminView();

    setInputValue("Edition year", "2030");
    fireEvent.click(screen.getByRole("button", { name: "Create edition" }));

    expect(await screen.findByText("Edition 2030 created and active.")).toBeDefined();

    await new Promise((resolve) => {
      window.setTimeout(resolve, 3100);
    });

    await waitFor(() => {
      expect(screen.queryByText("Edition 2030 created and active.")).toBeNull();
    });
  });

  it("keeps error feedback visible over time", async () => {
    vi.useFakeTimers();
    try {
      renderAdminView();

      setInputValue("Edition year", "2019");
      fireEvent.click(screen.getByRole("button", { name: "Create edition" }));

      await Promise.resolve();
      expect(screen.getByText("Edition year must be an integer from 2020 onward.")).toBeDefined();

      vi.advanceTimersByTime(5000);
      expect(screen.getByText("Edition year must be an integer from 2020 onward.")).toBeDefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it("reports rejected rider workbooks without claiming an import", async () => {
    const importSpy = vi.spyOn(TourApiClient.prototype, "importRiders").mockResolvedValue({
      status: "REJECTED", rowsProcessed: 0, errors: ["Row 2: invalid value."]
    });
    await loadAdminContext(7);
    const file = new File(["bad workbook"], "riders.xlsx");
    fireEvent.change(screen.getByLabelText("Rider workbook"), { target: { files: [file] } });
    fireEvent.click(screen.getByRole("button", { name: "Import riders" }));
    expect(await screen.findByText("Import rejected: Row 2: invalid value.")).toBeDefined();
    expect(importSpy).toHaveBeenCalledWith(7, file);
  });
});

describe("App player entry flows", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(TourApiClient.prototype, "getCurrentPlayerProfile").mockResolvedValue({
      playerId: 101, username: "player1", displayName: "Current Player"
    });
    window.localStorage.clear();
    window.history.replaceState(null, "", "/");
  });

  afterEach(() => {
    cleanup();
  });

  it("loads the account display name without a separate save button", async () => {
    mockPlayerEntryContext([], 20);
    renderEntryView();
    fireEvent.click(screen.getByRole("button", { name: "Load My Team" }));
    await waitFor(() => expect(getInputByLabel("Name").value).toBe("Current Player"));
    expect(getInputByLabel("Name").compareDocumentPosition(getInputByLabel("Team name")) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
    expect(screen.queryByRole("button", { name: "Save name" })).toBeNull();
    expect(screen.getByRole("button", { name: "Save draft" })).toHaveProperty("disabled", false);
  });

  it("rejects invalid names and preserves edits when draft saving fails", async () => {
    const riders = Array.from({ length: 14 }, (_, index) => ({
      riderId: index + 1, gameRiderNumber: index + 1, raceBibNumber: index + 1,
      name: `Rider ${index + 1}`, value: 2, nationality: "FRA", withdrawn: false
    }));
    mockPlayerEntryContext(riders, 20);
    const entry = {
      editionId: 1, playerId: 101, status: "DRAFT" as const, teamName: "Saved Team",
      riderIds: riders.map((rider) => rider.riderId), finisherCountPrediction: null
    };
    vi.spyOn(TourApiClient.prototype, "getCurrentEntry").mockResolvedValue(entry);
    const saveDraftSpy = vi.spyOn(TourApiClient.prototype, "saveEntryDraft").mockRejectedValue(new Error("API unavailable"));
    renderEntryView();
    fireEvent.click(screen.getByRole("button", { name: "Load My Team" }));
    await waitFor(() => expect(getInputByLabel("Name").value).toBe("Current Player"));
    for (const name of ["   ", "x".repeat(121)]) {
      setInputValue("Name", name);
      fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
      expect(await screen.findByText("Name must contain 1 to 120 characters and cannot be blank.")).toBeDefined();
      expect(saveDraftSpy).not.toHaveBeenCalled();
    }
    setInputValue("Name", "New Name");
    expect(screen.getByRole("button", { name: "Submit entry" })).toHaveProperty("disabled", true);
    expect(screen.getByText("Save your name changes before submitting.")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect(await screen.findAllByText("Save draft failed: API unavailable")).toHaveLength(2);
    expect(saveDraftSpy).toHaveBeenCalledWith(1, {
      displayName: "New Name", teamName: "Saved Team", riderIds: entry.riderIds, finisherCountPrediction: null
    });
    expect(getInputByLabel("Name").value).toBe("New Name");
    expect(getInputByLabel("Team name").value).toBe("Saved Team");
    expect(screen.getByRole("button", { name: "Submit entry" })).toHaveProperty("disabled", true);
  });

  it("disables draft saving until the name can be loaded and allows retrying", async () => {
    mockPlayerEntryContext([], 20);
    vi.mocked(TourApiClient.prototype.getCurrentPlayerProfile).mockRejectedValueOnce(new Error("API unavailable"));
    renderEntryView();
    fireEvent.click(screen.getByRole("button", { name: "Load My Team" }));
    expect(await screen.findByText("Failed to load name: API unavailable")).toBeDefined();
    expect(screen.getByRole("button", { name: "Save draft" })).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByRole("button", { name: "Retry loading name" }));
    await waitFor(() => expect(getInputByLabel("Name").value).toBe("Current Player"));
    expect(screen.getByRole("button", { name: "Save draft" })).toHaveProperty("disabled", false);
  });

  it("loads the entry view and handles missing saved entry", async () => {
    vi.spyOn(TourApiClient.prototype, "getCurrentEdition").mockResolvedValue({
      editionId: 1,
      year: 2027,
      isActive: true,
      entryDeadline: "2027-07-01T12:00:00Z",
      reserveBudget: 30,
      requiredNationality: "FRA",
      currentStage: 0,
      doublePointsStages: [5, 12]
    });
    vi.spyOn(TourApiClient.prototype, "listRiders").mockResolvedValue({
      editionId: 1,
      riders: []
    });
    vi.spyOn(TourApiClient.prototype, "getCurrentEntry").mockRejectedValue(new Error("API request failed: 404 Not Found"));
    vi.spyOn(TourApiClient.prototype, "getCurrentPredictions").mockRejectedValue(new Error("API request failed: 404 Not Found"));

    renderEntryView();

    fireEvent.click(screen.getByRole("button", { name: "Load My Team" }));

    expect(await screen.findAllByText("No saved entry found yet. Build your team and save a draft.")).toHaveLength(2);
    expect(screen.getByRole("heading", { name: "My Team Entry" })).toBeDefined();
    expect(screen.getByText("0/14 selected").classList.contains("score-chip--success")).toBe(false);
    expect(screen.getByText("Main team (1–11) 0/100").classList.contains("score-chip--success")).toBe(true);
    expect(screen.getByText("Reserves (12–13) 0/30").classList.contains("score-chip--success")).toBe(true);
    const selectedTeamHeading = screen.getByRole("heading", { name: "Selected team" });
    const predictionsHeading = screen.getByRole("heading", { name: "Predictions draft" });
    expect(selectedTeamHeading.compareDocumentPosition(predictionsHeading) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
    expect(screen.getByText("Submit is disabled until you save predictions.")).toBeDefined();
    expect(screen.getByRole("button", { name: "Submit entry" })).toHaveProperty("disabled", true);
  });

  it("opens the Available riders popup and closes it with Escape while restoring focus", async () => {
    mockPlayerEntryContext([
      { riderId: 1, gameRiderNumber: 1, raceBibNumber: 1, name: "Rider One", value: 2, nationality: "FRA", withdrawn: false }
    ], 20);
    renderEntryView();
    fireEvent.click(screen.getByRole("button", { name: "Load My Team" }));
    await screen.findByRole("heading", { name: "My Team Entry" });

    const trigger = screen.getByRole("button", { name: "Select position 1" });
    fireEvent.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "Available riders" });
    expect(document.activeElement).toBe(within(dialog).getByLabelText("Search available riders"));
    expect(within(dialog).getByRole("row", { name: /Rider One/ })).toBeDefined();

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(trigger);
  });

  it("saves the name and draft together with selected riders", async () => {
    const selectedRiderIds = [1, 10, 11, 12, 13, 2, 3, 4, 5, 6, 7, 8, 9, 14];
    const riders = Array.from({ length: 14 }, (_, index) => ({
      riderId: index + 1,
      gameRiderNumber: index + 1,
      raceBibNumber: index + 1,
      name: `Rider ${index + 1}`,
      value: index === 13 ? 86 : 2,
      nationality: "FRA",
      withdrawn: false
    }));

    mockPlayerEntryContext(riders, 4);
    const saveDraftSpy = vi.spyOn(TourApiClient.prototype, "saveEntryDraft").mockResolvedValue({
      editionId: 1,
      playerId: 101,
      status: "DRAFT",
      teamName: "Local Team",
      riderIds: riders.map((rider) => rider.riderId),
      finisherCountPrediction: 140,
      submittedAt: null
    });

    renderEntryView();

    fireEvent.click(screen.getByRole("button", { name: "Load My Team" }));
    await screen.findByRole("heading", { name: "My Team Entry" });

    fireEvent.change(screen.getByLabelText("Team name", { selector: "input" }), { target: { value: "Local Team" } });
    fireEvent.change(screen.getByLabelText("Finisher count prediction (optional)", { selector: "input" }), {
      target: { value: "140" }
    });

    for (const riderId of selectedRiderIds) {
      const teamRiderList = openAvailableRiders();
      fireEvent.click(within(teamRiderList).getByRole("row", { name: new RegExp(`Rider ${riderId}\\b`) }).querySelector("button") as HTMLElement);
      expect(screen.queryByRole("dialog", { name: "Available riders" })).toBeNull();
    }

    expect(screen.getByText("14/14 selected").classList.contains("score-chip--success")).toBe(true);
    expect(screen.getByText("Main team (1–11) 22/100").classList.contains("score-chip--success")).toBe(true);
    expect(screen.getByText("Reserves (12–13) 4/4").classList.contains("score-chip--success")).toBe(true);

    setInputValue("Name", "  Updated Player  ");
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect(getInputByLabel("Name")).toHaveProperty("disabled", true);

    await waitFor(() => {
      expect(saveDraftSpy).toHaveBeenCalledWith(1, {
        displayName: "Updated Player",
        teamName: "Local Team",
        riderIds: selectedRiderIds,
        finisherCountPrediction: 140
      });
    });
    const savedMessages = await screen.findAllByText("Draft entry saved.");
    expect(savedMessages).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Clear form" }).closest(".entry-form-grid")?.contains(savedMessages[0])).toBe(true);
    expect(screen.getByRole("heading", { name: "Predictions draft" }).closest("section")?.compareDocumentPosition(savedMessages[1])! & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
    expect(getInputByLabel("Name").value).toBe("Updated Player");
    expect(screen.queryByText("Save your name changes before submitting.")).toBeNull();
    expect(screen.getByRole("button", { name: "Submit entry" })).toHaveProperty("disabled", false);
    vi.mocked(TourApiClient.prototype.getCurrentPlayerProfile).mockResolvedValue({ playerId: 101, username: "player1", displayName: "Updated Player" });
    fireEvent.click(screen.getByRole("button", { name: "Refresh My Team" }));
    await waitFor(() => expect(getInputByLabel("Name").value).toBe("Updated Player"));
  });

  it("selects and removes riders at specific positions without shifting other riders", async () => {
    const riders = Array.from({ length: 3 }, (_, index) => ({
      riderId: index + 1, gameRiderNumber: index + 1, raceBibNumber: index + 1,
      name: `Rider ${index + 1}`, value: 2, nationality: "FRA", withdrawn: false
    }));
    mockPlayerEntryContext(riders, 20);
    const saveDraftSpy = vi.spyOn(TourApiClient.prototype, "saveEntryDraft");

    renderEntryView();
    fireEvent.click(screen.getByRole("button", { name: "Load My Team" }));
    await screen.findByRole("heading", { name: "My Team Entry" });
    setInputValue("Team name", "Team");
    const teamRiderList = openAvailableRiders(12);
    fireEvent.click(within(teamRiderList).getByRole("row", { name: /Rider 1/ }).querySelector("button") as HTMLElement);
    expect(screen.queryByRole("dialog", { name: "Available riders" })).toBeNull();
    const reopenedTeamRiderList = openAvailableRiders(3);
    fireEvent.click(within(reopenedTeamRiderList).getByRole("row", { name: /Rider 2/ }).querySelector("button") as HTMLElement);
    expect(screen.queryByRole("dialog", { name: "Available riders" })).toBeNull();

    expect(screen.getByRole("button", { name: "Select position 12" }).textContent).toContain("Rider 1");
    expect(screen.getByRole("button", { name: "Select position 3" }).textContent).toContain("Rider 2");
    expect(screen.getByText("Reserves (12–13) 2/20")).toBeDefined();
    const duplicateCheckDialog = openAvailableRiders();
    expect(within(duplicateCheckDialog).getByRole("row", { name: /Rider 1/ }).querySelector("button")).toHaveProperty("disabled", true);
    fireEvent.click(within(duplicateCheckDialog).getByRole("button", { name: "Close available riders" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove rider from position 3" }));
    expect(screen.getByText("1/14 selected").classList.contains("score-chip--success")).toBe(false);
    expect(screen.getByRole("button", { name: "Select position 3" }).textContent).toContain("Empty");
    expect(screen.getByRole("button", { name: "Select position 12" }).textContent).toContain("Rider 1");
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect(await screen.findAllByText("Select exactly 14 riders before saving.")).toHaveLength(2);
    expect(saveDraftSpy).not.toHaveBeenCalled();
  });

  it("replaces a rider in a full saved team and saves the correct position order", async () => {
    const riders = Array.from({ length: 15 }, (_, index) => ({
      riderId: index + 1, gameRiderNumber: index + 1, raceBibNumber: index + 1,
      name: `Rider ${index + 1}`, value: index === 14 ? 3 : 2, nationality: "FRA", withdrawn: false
    }));
    mockPlayerEntryContext(riders, 20);
    const entry = {
      editionId: 1, playerId: 101, status: "DRAFT" as const, teamName: "Saved Team",
      riderIds: riders.slice(0, 14).map((rider) => rider.riderId), finisherCountPrediction: null, submittedAt: null
    };
    vi.spyOn(TourApiClient.prototype, "getCurrentEntry").mockResolvedValue(entry);
    const expectedIds = [...entry.riderIds];
    expectedIds[11] = 15;
    const saveDraftSpy = vi.spyOn(TourApiClient.prototype, "saveEntryDraft").mockResolvedValue({ ...entry, riderIds: expectedIds });

    renderEntryView();
    fireEvent.click(screen.getByRole("button", { name: "Load My Team" }));
    expect(await screen.findAllByText("Loaded saved draft entry.")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Submit entry" })).toHaveProperty("disabled", false);
    const teamRiderList = openAvailableRiders(12);
    setInputValue("Search available riders", "Rider 15");
    fireEvent.click(within(teamRiderList).getByRole("row", { name: /Rider 15/ }).querySelector("button") as HTMLElement);
    expect(screen.queryByRole("dialog", { name: "Available riders" })).toBeNull();

    expect(screen.getByRole("button", { name: "Select position 12" }).textContent).toContain("Rider 15");
    expect(screen.getByRole("button", { name: "Select position 13" }).textContent).toContain("Rider 13");
    expect(screen.getByText("Reserves (12–13) 5/20")).toBeDefined();
    expect(screen.getByRole("button", { name: "Submit entry" })).toHaveProperty("disabled", true);
    expect(screen.getByText("Save your team changes before submitting.")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(saveDraftSpy).toHaveBeenCalledWith(1, {
      displayName: "Current Player", teamName: "Saved Team", riderIds: expectedIds, finisherCountPrediction: null
    }));
    expect(await screen.findAllByText("Draft entry saved.")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Submit entry" })).toHaveProperty("disabled", false);
  });

  it("rejects a draft when positions 1-11 exceed their fixed budget", async () => {
    const riders = Array.from({ length: 14 }, (_, index) => ({
      riderId: index + 1,
      gameRiderNumber: index + 1,
      raceBibNumber: index + 1,
      name: `Rider ${index + 1}`,
      value: 10,
      nationality: "FRA",
      withdrawn: false
    }));
    mockPlayerEntryContext(riders, 20);
    const saveDraftSpy = vi.spyOn(TourApiClient.prototype, "saveEntryDraft");

    renderEntryView();
    fireEvent.click(screen.getByRole("button", { name: "Load My Team" }));
    await screen.findByRole("heading", { name: "My Team Entry" });
    fireEvent.change(screen.getByLabelText("Team name", { selector: "input" }), { target: { value: "Over Budget" } });
    for (let riderId = 1; riderId <= 14; riderId += 1) {
      const teamRiderList = openAvailableRiders();
      fireEvent.click(within(teamRiderList).getByRole("row", { name: new RegExp(`Rider ${riderId}\\b`) }).querySelector("button") as HTMLElement);
      expect(screen.queryByRole("dialog", { name: "Available riders" })).toBeNull();
    }

    expect(screen.getByText("Main team (1–11) 110/100").classList.contains("score-chip--danger")).toBe(true);
    expect(screen.getByText("Reserves (12–13) 20/20").classList.contains("score-chip--success")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));

    expect(await screen.findAllByText("Main team value 110 exceeds budget 100 for positions 1-11.")).toHaveLength(2);
    expect(saveDraftSpy).not.toHaveBeenCalled();
  });

  it("rejects a draft when reserve positions 12-13 exceed the configured budget", async () => {
    const riders = Array.from({ length: 14 }, (_, index) => ({
      riderId: index + 1,
      gameRiderNumber: index + 1,
      raceBibNumber: index + 1,
      name: `Rider ${index + 1}`,
      value: 2,
      nationality: "FRA",
      withdrawn: false
    }));
    mockPlayerEntryContext(riders, 3);
    const saveDraftSpy = vi.spyOn(TourApiClient.prototype, "saveEntryDraft");

    renderEntryView();
    fireEvent.click(screen.getByRole("button", { name: "Load My Team" }));
    await screen.findByRole("heading", { name: "My Team Entry" });
    fireEvent.change(screen.getByLabelText("Team name", { selector: "input" }), { target: { value: "Reserve Over Budget" } });
    for (let riderId = 1; riderId <= 14; riderId += 1) {
      const teamRiderList = openAvailableRiders();
      fireEvent.click(within(teamRiderList).getByRole("row", { name: new RegExp(`Rider ${riderId}\\b`) }).querySelector("button") as HTMLElement);
      expect(screen.queryByRole("dialog", { name: "Available riders" })).toBeNull();
    }

    expect(screen.getByText("Reserves (12–13) 4/3").classList.contains("score-chip--danger")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));

    expect(await screen.findAllByText("Reserve value 4 exceeds reserve budget 3 for positions 12-13.")).toHaveLength(2);
    expect(saveDraftSpy).not.toHaveBeenCalled();
  });

  it("saves predictions draft from my team view", async () => {
    vi.spyOn(TourApiClient.prototype, "getCurrentEdition").mockResolvedValue({
      editionId: 1,
      year: 2027,
      isActive: true,
      entryDeadline: "2027-07-01T12:00:00Z",
      reserveBudget: 30,
      requiredNationality: "FRA",
      currentStage: 0,
      doublePointsStages: [5, 12]
    });
    vi.spyOn(TourApiClient.prototype, "listRiders").mockResolvedValue({
      editionId: 1,
      riders: Array.from({ length: 6 }, (_, index) => ({
        riderId: index + 1, gameRiderNumber: index + 1, raceBibNumber: index + 1,
        name: `Rider ${index + 1}`, value: 2, nationality: "FRA", withdrawn: false
      }))
    });
    vi.spyOn(TourApiClient.prototype, "getCurrentEntry").mockRejectedValue(new Error("API request failed: 404 Not Found"));
    vi.spyOn(TourApiClient.prototype, "getCurrentPredictions")
      .mockRejectedValueOnce(new Error("API request failed: 404 Not Found"))
      .mockResolvedValueOnce({
        editionId: 1,
        playerId: 101,
        predictions: [
          { classification: "GENERAL", riderIds: [1, 2, 3] },
          { classification: "POINTS", riderIds: [4, 5] },
          { classification: "MOUNTAINS", riderIds: [6] }
        ]
      });
    const savePredictionsSpy = vi.spyOn(TourApiClient.prototype, "savePredictions").mockResolvedValue({
      editionId: 1,
      playerId: 101,
      predictions: [
        { classification: "GENERAL", riderIds: [1, 2, 3] },
        { classification: "POINTS", riderIds: [4, 5] },
        { classification: "MOUNTAINS", riderIds: [6] }
      ]
    });

    renderEntryView();

    fireEvent.click(screen.getByRole("button", { name: "Load My Team" }));
    await screen.findByRole("heading", { name: "My Team Entry" });

    selectPredictionRider("General", 1, "Rider 1");
    selectPredictionRider("General", 2, "Rider 2");
    selectPredictionRider("General", 3, "Rider 3");
    selectPredictionRider("Points", 1, "Rider 4");
    selectPredictionRider("Points", 2, "Rider 5");
    selectPredictionRider("Mountains", 1, "Rider 6");

    fireEvent.click(screen.getByRole("button", { name: "Save predictions" }));

    await waitFor(() => {
      expect(savePredictionsSpy).toHaveBeenCalledWith(1, {
        predictions: [
          { classification: "GENERAL", riderIds: [1, 2, 3] },
          { classification: "POINTS", riderIds: [4, 5] },
          { classification: "MOUNTAINS", riderIds: [6] }
        ]
      });
    });
    expect(await screen.findAllByText("Predictions saved and verified.")).toHaveLength(2);
    expect(screen.queryByText("Submit is disabled until you save predictions.")).toBeNull();
  });

  it("reports an error when saved predictions do not match the submitted lists", async () => {
    mockPlayerEntryContext([{ riderId: 1, gameRiderNumber: 1, raceBibNumber: 1, name: "Rider 1", value: 2, nationality: "FRA", withdrawn: false }], 20);
    vi.spyOn(TourApiClient.prototype, "getCurrentPredictions")
      .mockResolvedValueOnce({ editionId: 1, playerId: 101, predictions: [] })
      .mockResolvedValueOnce({ editionId: 1, playerId: 101, predictions: [] });
    vi.spyOn(TourApiClient.prototype, "savePredictions").mockResolvedValue({
      editionId: 1,
      playerId: 101,
      predictions: [
        { classification: "GENERAL", riderIds: [1] },
        { classification: "POINTS", riderIds: [] },
        { classification: "MOUNTAINS", riderIds: [] }
      ]
    });

    renderEntryView();
    fireEvent.click(screen.getByRole("button", { name: "Load My Team" }));
    await screen.findByRole("heading", { name: "My Team Entry" });
    selectPredictionRider("General", 1, "Rider 1");

    fireEvent.click(screen.getByRole("button", { name: "Save predictions" }));

    expect(await screen.findAllByText(
      "Predictions were accepted, but the saved values did not match. Review the reloaded lists and try again."
    )).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Select General place 1" }).textContent).toContain("Empty");
  });

  it("opens the prediction rider popup for the selected classification place", async () => {
    mockPlayerEntryContext([
      { riderId: 42, gameRiderNumber: 42, raceBibNumber: 42, name: "Rider Forty Two", value: 6, nationality: "FRA", withdrawn: false }
    ], 20);
    renderEntryView();
    fireEvent.click(screen.getByRole("button", { name: "Load My Team" }));
    await screen.findByRole("heading", { name: "My Team Entry" });

    const trigger = screen.getByRole("button", { name: "Select Points place 4" });
    fireEvent.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "Choose prediction rider" });
    expect(within(dialog).getByText(/Points place 4/)).toBeDefined();
    expect(document.activeElement).toBe(within(dialog).getByLabelText("Find rider for prediction"));
    expect(within(dialog).getByText(/Rider Forty Two/)).toBeDefined();

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Choose prediction rider" })).toBeNull());
    expect(document.activeElement).toBe(trigger);
  });

  it("selects and removes riders in individual prediction places", async () => {
    vi.spyOn(TourApiClient.prototype, "getCurrentEdition").mockResolvedValue({
      editionId: 1,
      year: 2027,
      isActive: true,
      entryDeadline: "2027-07-01T12:00:00Z",
      reserveBudget: 30,
      requiredNationality: "FRA",
      currentStage: 0,
      doublePointsStages: [5, 12]
    });
    vi.spyOn(TourApiClient.prototype, "listRiders").mockResolvedValue({
      editionId: 1,
      riders: [
        {
          riderId: 42,
          gameRiderNumber: 42,
          raceBibNumber: 42,
          name: "Quick Add Rider",
          value: 6,
          nationality: "FRA",
          withdrawn: false
        }
      ]
    });
    vi.spyOn(TourApiClient.prototype, "getCurrentEntry").mockRejectedValue(new Error("API request failed: 404 Not Found"));
    vi.spyOn(TourApiClient.prototype, "getCurrentPredictions")
      .mockRejectedValueOnce(new Error("API request failed: 404 Not Found"))
      .mockResolvedValueOnce({
        editionId: 1,
        playerId: 101,
        predictions: [
          { classification: "GENERAL", riderIds: [42, 43] },
          { classification: "POINTS", riderIds: [42] },
          { classification: "MOUNTAINS", riderIds: [] }
        ]
      });

    renderEntryView();

    fireEvent.click(screen.getByRole("button", { name: "Load My Team" }));
    await screen.findByRole("heading", { name: "My Team Entry" });

    selectPredictionRider("General", 1, "Quick Add Rider", "Add", "Quick");
    selectPredictionRider("Points", 1, "Quick Add Rider");
    selectPredictionRider("Mountains", 1, "Quick Add Rider");
    expect(screen.getByRole("button", { name: "Select Mountains place 1" }).textContent).toContain("Quick Add Rider");
    fireEvent.click(screen.getByRole("button", { name: "Remove General place 1" }));
    expect(screen.getByRole("button", { name: "Select General place 1" }).textContent).toContain("Empty");
    expect(screen.getByRole("button", { name: "Select Points place 1" }).textContent).toContain("Quick Add Rider");
  });

  it("replaces saved predictions by place and preserves order across classifications", async () => {
    const riders = Array.from({ length: 6 }, (_, index) => ({
      riderId: index + 1, gameRiderNumber: index + 1, raceBibNumber: index + 1,
      name: `Rider ${index + 1}`, value: 2, nationality: "FRA", withdrawn: false
    }));
    mockPlayerEntryContext(riders, 20);
    vi.spyOn(TourApiClient.prototype, "getCurrentEntry").mockResolvedValue({
      editionId: 1, playerId: 101, status: "DRAFT", teamName: "Team", riderIds: [],
      finisherCountPrediction: null, submittedAt: null
    });
    const savedPredictions = [
      { classification: "GENERAL" as const, riderIds: [1, 2, 6, 4, 5] },
      { classification: "POINTS" as const, riderIds: [1, 2, 3, 4, 6] },
      { classification: "MOUNTAINS" as const, riderIds: [1, 6, 3, 4, 5] }
    ];
    vi.spyOn(TourApiClient.prototype, "getCurrentPredictions")
      .mockResolvedValueOnce({ editionId: 1, playerId: 101, predictions: savedPredictions.map((item) => ({ ...item, riderIds: [1, 2, 3, 4, 5] })) })
      .mockResolvedValueOnce({ editionId: 1, playerId: 101, predictions: savedPredictions });
    const saveSpy = vi.spyOn(TourApiClient.prototype, "savePredictions").mockResolvedValue({ editionId: 1, playerId: 101, predictions: savedPredictions });

    renderEntryView();
    fireEvent.click(screen.getByRole("button", { name: "Load My Team" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Submit entry" })).toHaveProperty("disabled", false));
    selectPredictionRider("General", 3, "Rider 6", "Replace");
    selectPredictionRider("Points", 5, "Rider 6", "Replace");
    selectPredictionRider("Mountains", 2, "Rider 6", "Replace");
    expect(screen.getByRole("button", { name: "Select General place 4" }).textContent).toContain("Rider 4");
    expect(screen.getByRole("button", { name: "Submit entry" })).toHaveProperty("disabled", true);
    expect(screen.getByText("Save your prediction changes before submitting.")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Select General place 2" }));
    const dialog = screen.getByRole("dialog", { name: "Choose prediction rider" });
    const choices = within(dialog).getByRole("list", { name: "Prediction rider choices" });
    const alreadySelected = within(choices).getByText(/Rider 1/).closest("li") as HTMLElement;
    expect(within(alreadySelected).getByRole("button", { name: "Selected" })).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByRole("button", { name: "Remove General place 2" }));
    expect(screen.getByRole("button", { name: "Select General place 3" }).textContent).toContain("Rider 6");
    fireEvent.click(screen.getByRole("button", { name: "Save predictions" }));
    expect(await screen.findAllByText("Fill earlier prediction places before saving; gaps cannot be saved.")).toHaveLength(2);
    expect(saveSpy).not.toHaveBeenCalled();

    selectPredictionRider("General", 2, "Rider 2");
    fireEvent.click(screen.getByRole("button", { name: "Save predictions" }));
    await waitFor(() => expect(saveSpy).toHaveBeenCalledWith(1, { predictions: savedPredictions }));
    expect(await screen.findAllByText("Predictions saved and verified.")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Submit entry" })).toHaveProperty("disabled", false);
    expect(screen.getByRole("button", { name: "Select Mountains place 2" }).textContent).toContain("Rider 6");
  });

  it("allows same rider across different prediction classifications", async () => {
    vi.spyOn(TourApiClient.prototype, "getCurrentEdition").mockResolvedValue({
      editionId: 1,
      year: 2027,
      isActive: true,
      entryDeadline: "2027-07-01T12:00:00Z",
      reserveBudget: 30,
      requiredNationality: "FRA",
      currentStage: 0,
      doublePointsStages: [5, 12]
    });
    vi.spyOn(TourApiClient.prototype, "listRiders").mockResolvedValue({
      editionId: 1,
      riders: [
        { riderId: 42, gameRiderNumber: 42, raceBibNumber: 42, name: "Conflict Rider", value: 20, nationality: "FRA", withdrawn: false },
        { riderId: 43, gameRiderNumber: 43, raceBibNumber: 43, name: "Second Rider", value: 18, nationality: "FRA", withdrawn: false }
      ]
    });
    vi.spyOn(TourApiClient.prototype, "getCurrentEntry").mockRejectedValue(new Error("API request failed: 404 Not Found"));
    vi.spyOn(TourApiClient.prototype, "getCurrentPredictions")
      .mockRejectedValueOnce(new Error("API request failed: 404 Not Found"))
      .mockResolvedValueOnce({
        editionId: 1,
        playerId: 101,
        predictions: [
          { classification: "GENERAL", riderIds: [42, 43] },
          { classification: "POINTS", riderIds: [42] },
          { classification: "MOUNTAINS", riderIds: [] }
        ]
      });
    const savePredictionsSpy = vi.spyOn(TourApiClient.prototype, "savePredictions").mockResolvedValue({
      editionId: 1,
      playerId: 101,
      predictions: [
        { classification: "GENERAL", riderIds: [42, 43] },
        { classification: "POINTS", riderIds: [42] },
        { classification: "MOUNTAINS", riderIds: [] }
      ]
    });

    renderEntryView();

    fireEvent.click(screen.getByRole("button", { name: "Load My Team" }));
    await screen.findByRole("heading", { name: "My Team Entry" });

    selectPredictionRider("General", 1, "Conflict Rider");
    selectPredictionRider("General", 2, "Second Rider");
    selectPredictionRider("Points", 1, "Conflict Rider");

    const savePredictionsButton = screen.getByRole("button", { name: "Save predictions" });
    expect(savePredictionsButton).toHaveProperty("disabled", false);
    fireEvent.click(savePredictionsButton);

    await waitFor(() => {
      expect(savePredictionsSpy).toHaveBeenCalledWith(1, {
        predictions: [
          { classification: "GENERAL", riderIds: [42, 43] },
          { classification: "POINTS", riderIds: [42] },
          { classification: "MOUNTAINS", riderIds: [] }
        ]
      });
    });
  });
});

describe("Edition browsing", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    window.history.replaceState(null, "", "/");
  });

  afterEach(cleanup);

  it("shows accepted public entries and published stage and final results", async () => {
    const edition = { editionId: 1, year: 2026, isActive: true, entryDeadline: "2026-07-01T12:00:00Z",
      reserveBudget: 20, requiredNationality: "FRA", currentStage: 21, doublePointsStages: [] };
    const standing = { rank: 1, playerId: 1, playerName: "Alice", teamName: "Accepted", totalPoints: 42 };
    vi.spyOn(TourApiClient.prototype, "listEditions").mockResolvedValue({ editions: [edition] });
    vi.spyOn(TourApiClient.prototype, "getCurrentEdition").mockResolvedValue(edition);
    vi.spyOn(TourApiClient.prototype, "getStandings").mockResolvedValue({ editionId: 1, stage: 21, standings: [standing] });
    vi.spyOn(TourApiClient.prototype, "getPlayerStandingDetail").mockResolvedValue({ editionId: 1, stage: 21, player: standing, stageHistory: [] });
    vi.spyOn(TourApiClient.prototype, "listRiders").mockResolvedValue({ editionId: 1, riders: [
      { riderId: 3, gameRiderNumber: 3, raceBibNumber: 3, name: "Rider Three", value: 10, nationality: "FRA", withdrawn: false }
    ] });
    vi.spyOn(TourApiClient.prototype, "getSubmittedEntry").mockResolvedValue({
      entry: { editionId: 1, playerId: 1, status: "SUBMITTED", teamName: "Accepted", riderIds: [3], finisherCountPrediction: 150 },
      predictions: { editionId: 1, playerId: 1, predictions: [{ classification: "GENERAL", riderIds: [3] }] }
    });
    vi.spyOn(TourApiClient.prototype, "getPublishedStageResult").mockResolvedValue({
      editionId: 1, stageNumber: 1, finishers: [{ place: 1, raceBibNumber: 3 }], lastFive: [],
      jerseyLeaders: { yellow: 3, points: 3, mountains: 3, white: 3 }
    });
    vi.spyOn(TourApiClient.prototype, "getPublishedFinalResults").mockResolvedValue({
      editionId: 1, generalTop5RiderIds: [3], pointsTop5RiderIds: [3], mountainsTop5RiderIds: [3], finisherCount: 150
    });
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Load Current Standings" }));
    fireEvent.click(await screen.findByRole("button", { name: "View" }));
    expect(await screen.findByText("Riders: Rider Three")).toBeDefined();
    expect(screen.getByText("Predicted finishers: 150")).toBeDefined();
    expect(screen.getByText("GENERAL: Rider Three")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "View stage result" }));
    expect(await screen.findByText("Finishers: 1: bib 3")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "View final results" }));
    expect(await screen.findByText("General: Rider Three")).toBeDefined();
    expect(screen.getByText("Finishers: 150")).toBeDefined();
  });

  it("browses historical data without offering edits and returns to the active edition", async () => {
    const historical = {
      editionId: 1, year: 2026, isActive: false, entryDeadline: "2026-07-01T12:00:00Z",
      reserveBudget: 25, requiredNationality: "FRA", currentStage: 21, doublePointsStages: [5]
    };
    const active = { ...historical, editionId: 2, year: 2027, isActive: true, entryDeadline: null, currentStage: 1 };
    vi.spyOn(TourApiClient.prototype, "listEditions").mockResolvedValue({ editions: [active, historical] });
    vi.spyOn(TourApiClient.prototype, "getEdition").mockResolvedValue(historical);
    vi.spyOn(TourApiClient.prototype, "getCurrentEdition").mockResolvedValue(active);
    vi.spyOn(TourApiClient.prototype, "getStandings").mockResolvedValue({ editionId: 1, stage: 21, standings: [] });
    vi.spyOn(TourApiClient.prototype, "listRiders").mockImplementation(async (editionId) => ({ editionId, riders: [] }));
    vi.spyOn(TourApiClient.prototype, "getCurrentEntry").mockImplementation(async (editionId) => ({
      editionId, playerId: 1, status: "SUBMITTED", teamName: "Old team", riderIds: [], finisherCountPrediction: 150
    }));
    vi.spyOn(TourApiClient.prototype, "getCurrentPredictions").mockImplementation(async (editionId) => ({
      editionId, playerId: 1, predictions: []
    }));
    vi.spyOn(TourApiClient.prototype, "getCurrentPlayerProfile").mockResolvedValue({ playerId: 1, username: "one", displayName: "One" });

    render(<App />);
    await screen.findByRole("option", { name: "2026 — Historical (read-only)" });
    fireEvent.change(screen.getByLabelText("Browse edition"), { target: { value: "1" } });
    await screen.findByText("Edition 2026 - Stage 21");
    expect(screen.getByText("Viewed edition (historical, read-only)")).toBeDefined();

    fireEvent.click(screen.getByRole("tab", { name: "Admin" }));
    await screen.findByText("2026 (historical, read-only)");
    expect(screen.queryByRole("button", { name: "Save reserve budget" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Import riders" })).toBeNull();
    expect(screen.queryByText("Stage results administration")).toBeNull();

    fireEvent.click(screen.getByRole("tab", { name: "My Team" }));
    await screen.findByText("SUBMITTED: Old team");
    expect(screen.queryByRole("button", { name: "Save draft" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Save predictions" })).toBeNull();

    fireEvent.change(screen.getByLabelText("Browse edition"), { target: { value: "current" } });
    expect(await screen.findByText("Entry is unavailable until the deadline is configured.")).toBeDefined();
    expect(screen.getByText("Viewed edition (active)")).toBeDefined();
    expect(screen.getByRole("button", { name: "Save draft" }).closest("fieldset")?.disabled).toBe(true);
  });
});

