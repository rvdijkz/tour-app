import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { requestJson, setAuthTokenProvider, ApiError } from "./httpClient";

describe("httpClient", () => {
  beforeEach(() => {
    setAuthTokenProvider(null);
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("performs GET request and parses JSON response", async () => {
    const mockData = { status: "UP" };
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify(mockData), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      })
    );

    const result = await requestJson<{ status: string }>("/health");
    expect(result).toEqual(mockData);
    expect(globalThis.fetch).toHaveBeenCalledWith(
      "/health",
      expect.objectContaining({
        headers: expect.any(Headers)
      })
    );
  });

  it("injects Bearer token when auth provider is registered", async () => {
    setAuthTokenProvider(() => "test-token-123");

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      })
    );

    await requestJson("/test");

    const callArgs = vi.mocked(globalThis.fetch).mock.calls[0];
    const headers = callArgs[1]?.headers as Headers;
    expect(headers.get("Authorization")).toBe("Bearer test-token-123");
  });

  it("throws ApiError with status and details when response is non-2xx", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ message: "Not Found", code: "NOT_FOUND" }), {
        status: 404,
        headers: { "Content-Type": "application/json" }
      })
    );

    await expect(requestJson("/missing")).rejects.toThrow(ApiError);
  });
});
