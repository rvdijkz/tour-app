import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import type { Edition, PlayerDetail, Rider } from "./api/types";

const settings: Edition["settings"] = {
  entryDeadline: "2027-07-03T10:00:00Z",
  reserveBudget: 20,
  position11Nationality: "FRA",
  doublePointsStages: [4, 9],
  entryOpen: false,
  teamRulesLocked: true,
  doublePointsLocked: true,
  reopeningAllowed: false
};

const editions: Edition[] = [
  { id: "e2027", year: 2027, active: true, settings },
  { id: "e2026", year: 2026, active: false, settings }
];

function rider(number: number, name: string, value: number, nationality: string): Rider {
  return { id: `r${number}`, name, gameNumber: number, raceBibNumber: 100 + number, value, nationality };
}

const alpha = rider(1, "Alpha", 30, "SLO");
const bravo = rider(2, "Bravo", 10, "NED");
const charlie = rider(3, "Charlie", 20, "BEL");

const detail: PlayerDetail = {
  participant: { playerId: "p1", playerName: "Rob", teamName: "Yellow Train" },
  entry: {
    predictedFinisherCount: 150,
    team: [{ position: 3, rider: alpha }],
    predictions: [{ classification: "GENERAL", place: 1, rider: alpha }]
  },
  totalPoints: 14,
  rank: 1,
  stages: [
    {
      stageNumber: 5,
      points: 10,
      cumulativePoints: 10,
      substitutions: [{ position: 3, withdrawn: alpha, replacement: bravo, scoresFromStage: 6 }],
      riderPoints: [
        { position: 3, rider: alpha, rule: "STAGE_PLACING", points: 8 },
        { position: 3, rider: alpha, rule: "POSITION_BONUS", points: 2 }
      ]
    }
  ],
  predictionPoints: [{ classification: "GENERAL", predictedPlace: 1, rider: alpha, basePoints: 3, exactPlaceBonus: 1 }]
};

/** Responses by path; tests add or replace what they need. Any other path answers with a 404. */
let responses: Record<string, unknown>;

/** MemoryRouter keeps the URL in memory, so each test can start on any page. */
function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.restoreAllMocks();
  responses = {
    "/editions": editions,
    "/editions/e2027/participants": [],
    "/editions/e2026/participants": [],
    "/editions/e2027/standings": {
      editionId: "e2027",
      throughStage: 5,
      finalStandings: false,
      rows: [{ rank: 1, playerId: "p1", playerName: "Rob", teamName: "Yellow Train", points: 14 }]
    },
    "/editions/e2026/standings": { editionId: "e2026", throughStage: 21, finalStandings: true, rows: [] },
    "/editions/e2027/players/p1": detail,
    "/editions/e2027/riders": [alpha, bravo, charlie]
  };
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const path = new URL(String(input), "http://localhost").pathname;
    return path in responses
      ? new Response(JSON.stringify(responses[path]))
      : new Response(JSON.stringify({ code: "NOT_FOUND", message: "Not found" }), { status: 404 });
  });
});

describe("App", () => {
  it("opens the active edition and links to the player's details", async () => {
    renderAt("/");

    expect(await screen.findByText("Standings after stage 5")).toBeDefined();
    expect(screen.getByText("Active edition")).toBeDefined();
    fireEvent.click(screen.getByRole("link", { name: "Yellow Train" }));

    expect(await screen.findByText("Rob, rank 1, 14 points")).toBeDefined();
    expect(screen.getByText("Position bonus")).toBeDefined();
    expect(screen.getByText("Bravo replaces Alpha in position 3 and scores from stage 6.")).toBeDefined();
    expect(screen.getByText("Alpha (4 points)")).toBeDefined();
  });

  it("switches to a historical edition", async () => {
    renderAt("/2027/standings");

    fireEvent.change(await screen.findByLabelText("Edition"), { target: { value: "2026" } });

    expect(await screen.findByText("Final standings")).toBeDefined();
    expect(screen.getByText("Historical, read-only")).toBeDefined();
  });

  it("explains that teams are hidden before the deadline", async () => {
    responses["/editions/e2027/standings"] = { editionId: "e2027", finalStandings: false, rows: [] };
    renderAt("/2027/standings");

    expect(await screen.findByText("Teams become visible here after the entry deadline.")).toBeDefined();
  });

  it("explains that a player is not available", async () => {
    renderAt("/2027/players/unknown");

    expect(await screen.findByText(/This player is not available/)).toBeDefined();
  });

  it("sorts riders by the chosen column", async () => {
    renderAt("/2027/riders");
    const names = () =>
      screen
        .getAllByRole("row")
        .slice(1)
        .map((row) => within(row).getAllByRole("cell")[1].textContent);

    await screen.findByText("Alpha");
    expect(names()).toEqual(["Alpha", "Bravo", "Charlie"]);
    fireEvent.click(screen.getByRole("button", { name: "Value" }));
    expect(names()).toEqual(["Bravo", "Charlie", "Alpha"]);
    fireEvent.click(screen.getByRole("button", { name: "Country" }));
    expect(names()).toEqual(["Charlie", "Bravo", "Alpha"]);
  });

  it("shows stage results with rider names", async () => {
    responses["/editions/e2027/stages"] = [
      {
        stageNumber: 1,
        doublePoints: false,
        result: {
          finishers: [101],
          lastFinishers: [102],
          yellowJersey: 103,
          greenJersey: 103,
          polkaDotJersey: 103,
          whiteJersey: 103,
          withdrawals: []
        }
      }
    ];
    renderAt("/2027/results");

    expect(await screen.findByText("Alpha (101)")).toBeDefined();
    expect(screen.getByText("Not awarded")).toBeDefined();
    expect(screen.queryByText("Final classifications")).toBeNull();
  });

  it("shows the deadline in Dutch time", async () => {
    renderAt("/2027/settings");

    expect(await screen.findByText(/3 July 2027.*12:00 \(Dutch time\)/)).toBeDefined();
  });

  it("reports that the server cannot be reached", async () => {
    vi.mocked(globalThis.fetch).mockRejectedValue(new TypeError("Failed to fetch"));
    renderAt("/");

    expect((await screen.findByRole("alert")).textContent).toContain("could not be reached");
  });
});
