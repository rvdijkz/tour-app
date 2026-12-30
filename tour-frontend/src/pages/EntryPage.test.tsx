import { fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Edition, EntryData, MyEntry, Rider } from "../api/types";
import { renderAt } from "../test/renderAt";

const edition: Edition = {
  id: "e1",
  year: 2027,
  active: true,
  settings: {
    entryDeadline: "2027-07-03T10:00:00Z",
    reserveBudget: 20,
    position11Nationality: "FRA",
    doublePointsStages: [],
    entryOpen: true,
    teamRulesLocked: false,
    doublePointsLocked: false,
    reopeningAllowed: false
  }
};

const riders: Rider[] = [
  { id: "r1", name: "Alpha", gameNumber: 1, raceBibNumber: 1, value: 60, nationality: "SLO" },
  { id: "r2", name: "Bravo", gameNumber: 2, raceBibNumber: 2, value: 45, nationality: "NED" },
  { id: "r3", name: "Charlie", gameNumber: 3, raceBibNumber: 3, value: 5, nationality: "FRA" }
];

let entry: MyEntry;
/** Answers a save or submission; tests replace it to simulate a rejection. */
let respond: (path: string, body: EntryData) => Response;
let sent: { path: string; body: EntryData }[];

beforeEach(() => {
  vi.restoreAllMocks();
  sent = [];
  entry = { editionId: "e1", editable: true, draftViolations: [], unsubmittedChanges: false };
  respond = (path, body) => {
    const submitted = path.endsWith("/submission");
    entry = {
      ...entry,
      draft: body,
      draftViolations: submitted ? [] : [{ message: "The team needs 14 riders" }],
      unsubmittedChanges: !submitted,
      ...(submitted && { submitted: body, submittedAt: "2027-06-01T10:00:00Z" })
    };
    return new Response(JSON.stringify(entry));
  };
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const path = String(input);
    if (init?.body) {
      const body = JSON.parse(String(init.body)) as EntryData;
      sent.push({ path, body });
      return respond(path, body);
    }
    const answers: Record<string, unknown> = {
      "/me": { playerId: "p1", username: "rob", administrator: false },
      "/editions": [edition],
      "/editions/e1/riders": riders,
      "/me/editions/e1/entry": entry
    };
    return new Response(JSON.stringify(answers[path]));
  });
});

async function openForm() {
  renderAt("/2027/entry");
  await screen.findByLabelText("Position 1");
}

function choose(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

describe("EntryPage", () => {
  it("saves an incomplete draft and explains that this is not taking part", async () => {
    await openForm();
    choose("Team name", "Yellow Train");
    choose("Position 3", "r1");
    choose("General (yellow), place 2", "r2");
    expect(screen.getByText("You have unsaved changes.")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));

    expect(await screen.findByText("Draft saved.")).toBeDefined();
    expect(sent).toEqual([
      {
        path: "/me/editions/e1/entry/draft",
        body: {
          teamName: "Yellow Train",
          team: [{ position: 3, riderId: "r1" }],
          predictions: [{ classification: "GENERAL", place: 2, riderId: "r2" }]
        }
      }
    ]);
    expect(screen.queryByText("You have unsaved changes.")).toBeNull();
    expect(screen.getByText("You are not taking part yet.")).toBeDefined();
    expect(screen.getByText("The team needs 14 riders")).toBeDefined();
  });

  it("submits with the other button", async () => {
    await openForm();
    choose("Riders who will finish the Tour", "150");
    fireEvent.click(screen.getByRole("button", { name: "Definitief indienen" }));

    expect(await screen.findByText("You are taking part.")).toBeDefined();
    expect(sent[0].path).toBe("/me/editions/e1/entry/submission");
    expect(sent[0].body.predictedFinisherCount).toBe(150);
  });

  it("keeps the input and lists the reasons when a submission is rejected", async () => {
    respond = () =>
      new Response(
        JSON.stringify({
          code: "ENTRY_INVALID",
          message: "The entry cannot be submitted",
          errors: [{ message: "A team name is required" }]
        }),
        { status: 400 }
      );
    await openForm();
    choose("Your name", "Rob");
    fireEvent.click(screen.getByRole("button", { name: "Definitief indienen" }));

    expect(within(await screen.findByRole("alert")).getByText("A team name is required")).toBeDefined();
    expect(screen.getByLabelText<HTMLInputElement>("Your name").value).toBe("Rob");
    expect(screen.getByText("You have unsaved changes.")).toBeDefined();
  });

  it("shows when a budget is exceeded", async () => {
    await openForm();
    choose("Position 1", "r1");
    expect(screen.getByText("Positions 1-11: 60 of 100 used")).toBeDefined();
    choose("Position 2", "r2");
    expect(screen.getByText("Positions 1-11: 105 of 100 used, 5 too much")).toBeDefined();
  });

  it("prevents duplicates per list and limits position 11 to the nationality", async () => {
    await openForm();
    choose("Position 1", "r1");

    const option = (label: string, name: RegExp) =>
      within(screen.getByLabelText(label)).queryByRole<HTMLOptionElement>("option", { name });
    expect(option("Position 2", /Alpha/)?.disabled).toBe(true);
    expect(option("General (yellow), place 1", /Alpha/)?.disabled).toBe(false);
    expect(option("Position 11", /Bravo/)).toBeNull();
    expect(option("Position 11", /Charlie/)).not.toBeNull();
  });

  it("explains that a different draft does not replace the submitted entry", async () => {
    const submitted: EntryData = { teamName: "Version A", team: [], predictions: [] };
    entry = {
      ...entry,
      submitted,
      submittedAt: "2027-06-01T10:00:00Z",
      draft: { ...submitted, teamName: "Draft B" },
      unsubmittedChanges: true
    };
    await openForm();

    expect(screen.getByLabelText<HTMLInputElement>("Team name").value).toBe("Draft B");
    expect(screen.getByText(/the submitted version keeps counting/)).toBeDefined();
  });

  it("shows the submitted entry read-only after the deadline", async () => {
    entry = {
      ...entry,
      editable: false,
      submitted: { teamName: "Version A", team: [], predictions: [] },
      draft: { teamName: "Draft B", team: [], predictions: [] }
    };
    await openForm();

    expect(screen.getByLabelText<HTMLInputElement>("Team name").value).toBe("Version A");
    expect(screen.getByLabelText("Team name").matches(":disabled")).toBe(true);
    expect(screen.queryByRole("button", { name: "Save draft" })).toBeNull();
  });

  it("asks for confirmation before leaving with unsaved changes", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    await openForm();
    choose("Team name", "Yellow Train");

    fireEvent.click(screen.getByRole("link", { name: "Settings" }));
    expect(confirm).toHaveBeenCalledOnce();
    expect(screen.getByLabelText<HTMLInputElement>("Team name").value).toBe("Yellow Train");

    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByRole("link", { name: "Settings" }));
    expect(await screen.findByRole("heading", { name: "Settings" })).toBeDefined();
  });

  it("hides the administration pages from players", async () => {
    renderAt("/2027/admin/setup");

    expect(await screen.findByText("Only an administrator can use this page.")).toBeDefined();
    expect(screen.queryByRole("link", { name: "Set up edition" })).toBeNull();
  });
});
