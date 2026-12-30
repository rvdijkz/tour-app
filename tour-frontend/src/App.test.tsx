import { render, screen, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import App from "./App";

describe("App Component", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders header and displays backend status when healthy", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ status: "UP" }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      })
    );

    render(<App />);

    expect(screen.getByText("Tour de France Game")).toBeDefined();
    expect(screen.getByText("Checking backend connectivity...")).toBeDefined();

    await waitFor(() => {
      expect(screen.getByText("UP")).toBeDefined();
    });
  });

  it("displays error message when backend call fails", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error("Network Error"));

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/Network Error/)).toBeDefined();
    });
  });
});
