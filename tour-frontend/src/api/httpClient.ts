/**
 * HTTP Client Configuration & Request Handling
 *
 * This module provides a centralized HTTP client for making API requests to the Tour backend.
 * It encapsulates common cross-cutting concerns:
 * - Dynamic base URL resolution (via environment variable VITE_API_BASE_URL or fallback)
 * - Bearer token authorization header injection (ready for future OIDC/Keycloak integration)
 * - Consistent JSON request/response parsing and HTTP error normalization
 */

import type { Problem } from "./types";

/**
 * Custom error class for API failures that preserves status code and parsed body.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly details?: Problem;

  constructor(status: number, message: string, details?: Problem) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

/**
 * Token provider abstraction allowing token injection without hardcoding auth mechanics.
 * In dev mode, this returns undefined; in production, it retrieves the active OIDC JWT.
 */
let authTokenProvider: (() => string | null | undefined) | null = null;

/**
 * Configures the auth token provider used by the HTTP client for Authorization headers.
 *
 * @param provider - Function returning the current Bearer token or null
 */
export function setAuthTokenProvider(provider: (() => string | null | undefined) | null): void {
  authTokenProvider = provider;
}

/**
 * Resolves the base URL for the backend API.
 * Uses Vite's `import.meta.env.VITE_API_BASE_URL` if defined, defaulting to empty string (same host).
 */
export function getApiBaseUrl(): string {
  return import.meta.env?.VITE_API_BASE_URL ?? "";
}

/**
 * Options for making an HTTP request via `requestJson`.
 */
export interface RequestOptions extends RequestInit {
  /** Optional query parameters appended to the URL */
  params?: Record<string, string | number | boolean | undefined>;
}

/**
 * Executes an HTTP request expecting a JSON response.
 *
 * Why this abstraction is used:
 * - Centralizes Authorization header injection across all API calls.
 * - Guarantees correct Content-Type and Accept headers.
 * - Converts non-2xx responses into strongly-typed `ApiError` instances.
 *
 * @template T - Expected shape of the parsed JSON response body
 * @param endpoint - Relative endpoint path (e.g. "/health")
 * @param options - Request options including HTTP method, headers, and body
 * @returns Parsed JSON response promise
 */
export async function requestJson<T>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<T> {
  const baseUrl = getApiBaseUrl();
  let fullUrl = `${baseUrl}${endpoint}`;

  if (options.params) {
    const searchParams = new URLSearchParams();
    for (const [key, value] of Object.entries(options.params)) {
      if (value !== undefined) {
        searchParams.append(key, String(value));
      }
    }
    const queryString = searchParams.toString();
    if (queryString) {
      fullUrl += `${fullUrl.includes("?") ? "&" : "?"}${queryString}`;
    }
  }

  const headers = new Headers(options.headers || {});
  if (!headers.has("Accept")) {
    headers.set("Accept", "application/json");
  }

  if (options.body && !(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  // Inject Bearer token if configured and not already supplied
  if (!headers.has("Authorization") && authTokenProvider) {
    const token = authTokenProvider();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }

  const response = await fetch(fullUrl, {
    ...options,
    headers
  });

  if (!response.ok) {
    let errorDetails: Problem | undefined;
    try {
      errorDetails = await response.json();
    } catch {
      // Body was not JSON; use default error response
    }
    const message = errorDetails?.message || `HTTP error ${response.status}: ${response.statusText}`;
    throw new ApiError(response.status, message, errorDetails);
  }

  // Handle 204 No Content
  if (response.status === 204) {
    return {} as T;
  }

  return response.json() as Promise<T>;
}

const HTTP_NOT_FOUND = 404;

/** For data that may not exist yet: turns a 404 into null and passes on every other error. */
export async function nullWhenNotFound<T>(request: Promise<T>): Promise<T | null> {
  try {
    return await request;
  } catch (error) {
    if (error instanceof ApiError && error.status === HTTP_NOT_FOUND) {
      return null;
    }
    throw error;
  }
}
