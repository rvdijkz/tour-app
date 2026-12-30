import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Edition, Rider, StageStatus } from "../api/types";
import { renderAt } from "../test/renderAt";

const FINAL_STAGE = 21;

let edition: Edition;
let editions: Edition[];
let stages: StageStatus[];
/** Answers requests that change something, by method and path. */
let actions: Record<string, (body: unknown) => Response>;
let sent: { action: string; body: unknown }[];

const riders: Rider[] = Array.from({ length: 30 }, (_, index) => ({
  id: `r${index + 1}`,
  name: `Rider ${index + 1}`,
  gameNumber: index + 1,
  raceBibNumber: 101 + index,
  value: 5,
  nationality: "FRA"
}));

function setStages(statuses: StageStatus["status"][], entryClosed = true) {
  stages = Array.from({ length: FINAL_STAGE }, (_, index) => {
    const latest = statuses.length - 1;
    const isNext = index === latest + 1 && (index === 0 || statuses[latest] === "PUBLISHED");
    return {
      stageNumber: index + 1,
      doublePoints: false,
      editable: entryClosed && (index === latest || isNext),
      status: statuses[index]
    };
  });
}

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(window, "confirm").mockReturnValue(true);
  edition = {
    id: "e1",
    year: 2027,
    active: true,
    settings: {
      reserveBudget: 20,
      position11Nationality: "FRA",
      doublePointsStages: [4],
      entryOpen: false,
      teamRulesLocked: false,
      doublePointsLocked: false,
      reopeningAllowed: false
    }
  };
  editions = [edition];
  actions = {};
  sent = [];
  setStages([]);
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const path = String(input);
    const method = init?.method ?? "GET";
    if (method !== "GET") {
      const body: unknown = typeof init?.body === "string" ? JSON.parse(init.body) : init?.body;
      sent.push({ action: `${method} ${path}`, body });
      return actions[`${method} ${path}`](body);
    }
    const answers: Record<string, unknown> = {
      "/me": { playerId: "p1", username: "admin", administrator: true },
      "/editions": editions,
      "/editions/e1": edition,
      "/editions/e1/riders": riders,
      "/admin/editions/e1/stages": stages
    };
    return path in answers
      ? new Response(JSON.stringify(answers[path]))
      : new Response(JSON.stringify({ code: "NOT_FOUND", message: "Not found" }), { status: 404 });
  });
});

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function press(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

function fillStage() {
  for (let place = 1; place <= 20; place++) {
    fill(`Top 20, ${place}`, String(100 + place));
  }
  for (let place = 1; place <= 5; place++) {
    fill(`Last five, last rider first, ${place}`, String(131 - place));
  }
  for (const jersey of ["Yellow", "Green", "Polka dot", "White"]) {
    fill(jersey, "101");
  }
}

describe("Set up edition", () => {
  it("creates the first edition and opens its setup page", async () => {
    editions = [];
    actions["POST /admin/editions"] = () => {
      editions = [edition];
      return new Response(JSON.stringify(edition), { status: 201 });
    };
    renderAt("/");
    await screen.findByText("No edition has been created yet.");
    fill("Year", "2027");
    press("Create edition");

    expect(await screen.findByRole("heading", { name: "Set up edition 2027" })).toBeDefined();
    expect(sent[0].body).toEqual({ year: 2027 });
  });

  it("sends only changed settings, with the deadline converted from Dutch time", async () => {
    actions["PATCH /admin/editions/e1/settings"] = (body) => {
      edition = { ...edition, settings: { ...edition.settings, ...(body as object) } };
      editions = [edition];
      return new Response(JSON.stringify(edition));
    };
    renderAt("/2027/admin/setup");
    await screen.findByLabelText("Entry deadline (Dutch time)");
    fill("Entry deadline (Dutch time)", "2027-07-03T12:00");
    fireEvent.click(screen.getByLabelText("2"));
    press("Save settings");

    expect(await screen.findByText("Settings saved.")).toBeDefined();
    expect(sent[0].body).toEqual({ entryDeadline: "2027-07-03T10:00:00.000Z", doublePointsStages: [2, 4] });
    expect(screen.getByLabelText<HTMLInputElement>("Entry deadline (Dutch time)").value).toBe("2027-07-03T12:00");
  });

  it("explains locked settings", async () => {
    edition.settings = { ...edition.settings, teamRulesLocked: true, doublePointsLocked: true };
    renderAt("/2027/admin/setup");

    expect(await screen.findByText(/Riders can no longer be imported/)).toBeDefined();
    expect(screen.getByLabelText("Budget for the two reserves").matches(":disabled")).toBe(true);
    expect(screen.getByLabelText("Entry deadline (Dutch time)").matches(":disabled")).toBe(true);
    expect(screen.getByLabelText("4").matches(":disabled")).toBe(true);
  });

  it("uploads the rider file and lists rejected rows", async () => {
    actions["POST /admin/editions/e1/rider-import"] = () =>
      new Response(
        JSON.stringify({
          code: "RIDER_IMPORT_INVALID",
          message: "The import was rejected; no riders were imported",
          errors: [{ row: 3, field: "Value", message: "Must be a whole number from 2 through 86" }]
        }),
        { status: 400 }
      );
    renderAt("/2027/admin/setup");
    const file = new File(["x"], "riders.xlsx");
    fireEvent.change(await screen.findByLabelText("Excel file"), { target: { files: [file] } });
    press("Import riders");

    expect(await screen.findByText("Row 3, Value: Must be a whole number from 2 through 86")).toBeDefined();
    expect((sent[0].body as FormData).get("file")).toBeInstanceOf(File);
  });
});

describe("Enter stages", () => {
  it("is closed before the deadline", async () => {
    setStages([], false);
    renderAt("/2027/admin/stages");

    expect(await screen.findByText("Stage results can be entered after the entry deadline.")).toBeDefined();
  });

  it("saves a stage, shows rider names and then allows the next stage", async () => {
    actions["PUT /admin/editions/e1/stages/1"] = () => {
      setStages(["PUBLISHED"]);
      return new Response(JSON.stringify(stages[0]));
    };
    renderAt("/2027/admin/stages");
    await screen.findByLabelText("Top 20, 1");
    fill("Top 20, 1", "999");
    expect(screen.getByText("Unknown number")).toBeDefined();
    fillStage();
    fill("Withdrawals, separated by commas", "121, 122");
    expect(screen.getByText("Rider 21, Rider 22")).toBeDefined();
    press("Save and calculate");

    expect(await screen.findByText("Stage 1 has been calculated and published.")).toBeDefined();
    expect(sent[0].body).toEqual({
      finishers: Array.from({ length: 20 }, (_, index) => 101 + index),
      lastFinishers: [130, 129, 128, 127, 126],
      yellowJersey: 101,
      greenJersey: 101,
      polkaDotJersey: 101,
      whiteJersey: 101,
      withdrawals: [121, 122]
    });

    fill("Stage", "2");
    await waitFor(() => expect(screen.getByLabelText<HTMLInputElement>("Top 20, 1").value).toBe(""));
    expect(window.confirm).not.toHaveBeenCalled();
  });

  it("offers a retry after a failed calculation", async () => {
    actions["PUT /admin/editions/e1/stages/1"] = () => {
      setStages(["FAILED"]);
      return new Response(JSON.stringify(stages[0]));
    };
    actions["POST /admin/editions/e1/stages/1/calculation"] = () => {
      setStages(["PUBLISHED"]);
      return new Response(JSON.stringify(stages[0]));
    };
    renderAt("/2027/admin/stages");
    await screen.findByLabelText("Top 20, 1");
    fillStage();
    press("Save and calculate");

    expect((await screen.findByRole("alert")).textContent).toContain("calculation failed");
    press("Retry calculation");

    expect(await screen.findByText("Stage 1 has been calculated and published.")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Retry calculation" })).toBeNull();
  });
});

describe("Enter final results", () => {
  it("waits for stage 21", async () => {
    renderAt("/2027/admin/final");

    expect(await screen.findByText("Final results can be entered once stage 21 has been published.")).toBeDefined();
  });

  it("saves the top fives and the number of finishers", async () => {
    setStages(Array<StageStatus["status"]>(FINAL_STAGE).fill("PUBLISHED"));
    actions["PUT /admin/editions/e1/final-results"] = (input) =>
      new Response(JSON.stringify({ input, status: "PUBLISHED", savedAt: "2027-07-25T18:00:00Z" }));
    renderAt("/2027/admin/final");
    await screen.findByLabelText("General (yellow), 1");
    for (const list of ["General (yellow)", "Points (green)", "Mountains (polka dot)"]) {
      for (let place = 1; place <= 5; place++) {
        fill(`${list}, ${place}`, String(100 + place));
      }
    }
    fill("Riders who finished the race", "28");
    press("Save and calculate");

    expect(await screen.findByText("The final standings have been published.")).toBeDefined();
    const topFive = [101, 102, 103, 104, 105];
    expect(sent[0].body).toEqual({ general: topFive, points: topFive, mountains: topFive, finisherCount: 28 });
  });
});
