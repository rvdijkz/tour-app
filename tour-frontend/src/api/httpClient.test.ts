import { describe, expect, it, vi } from "vitest";
import { FetchHttpClient } from "./httpClient";
import { TokenProvider } from "./tokenProvider";

describe("FetchHttpClient", () => {
  it("adds bearer token when token provider returns one", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: "UP" })
    });

    vi.stubGlobal("fetch", fetchMock);

    const client = new FetchHttpClient({
      baseUrl: "http://localhost:8080",
      tokenProvider: new TokenProvider(() => "sample-token")
    });

    await client.request<{ status: string }>("/health");

    const [, requestInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = requestInit.headers as Headers;

    expect(headers.get("Authorization")).toBe("Bearer sample-token");
    vi.unstubAllGlobals();
  });

  it("does not add authorization header when token is missing", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: "UP" })
    });

    vi.stubGlobal("fetch", fetchMock);

    const client = new FetchHttpClient({
      baseUrl: "http://localhost:8080",
      tokenProvider: new TokenProvider(() => null)
    });

    await client.request<{ status: string }>("/health");

    const [, requestInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = requestInit.headers as Headers;

    expect(headers.get("Authorization")).toBeNull();
    vi.unstubAllGlobals();
  });

  it("includes API error code and message when a request fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
      statusText: "Internal Server Error",
      json: async () => ({ code: "INTERNAL_SERVER_ERROR", message: "Unexpected server error." })
    }));

    const client = new FetchHttpClient({
      baseUrl: "http://localhost:8080",
      tokenProvider: new TokenProvider(() => null)
    });

    await expect(client.request("/entries/draft", { method: "PUT" })).rejects.toThrow(
      "API request failed: 500 Internal Server Error — INTERNAL_SERVER_ERROR: Unexpected server error."
    );
    vi.unstubAllGlobals();
  });

  it("sends multipart data without overriding the browser content type", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
    vi.stubGlobal("fetch", fetchMock);
    const client = new FetchHttpClient({ baseUrl: "http://localhost:8080", tokenProvider: new TokenProvider(() => "token") });
    const body = new FormData();
    body.append("file", new File(["data"], "riders.xlsx"));
    await client.request("/import", { method: "POST", body });
    const [, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(options.body).toBe(body);
    expect((options.headers as Headers).get("Content-Type")).toBeNull();
    expect((options.headers as Headers).get("Authorization")).toBe("Bearer token");
    vi.unstubAllGlobals();
  });
});

