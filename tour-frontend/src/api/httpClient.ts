import { TokenProvider } from "./tokenProvider";

/**
 * Request parameters accepted by the small HTTP client wrapper.
 */
export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  headers?: Record<string, string>;
}

/**
 * Narrow HTTP client contract used by the API service layer.
 */
export interface HttpClient {
  request<TResponse>(path: string, options?: RequestOptions): Promise<TResponse>;
}

export interface HttpClientDependencies {
  baseUrl: string;
  tokenProvider: TokenProvider;
}

type ApiErrorPayload = {
  code?: unknown;
  message?: unknown;
};

function isApiErrorPayload(value: unknown): value is ApiErrorPayload {
  return typeof value === "object" && value !== null;
}

export class FetchHttpClient implements HttpClient {
  private readonly baseUrl: string;
  private readonly tokenProvider: TokenProvider;

  constructor(dependencies: HttpClientDependencies) {
    this.baseUrl = dependencies.baseUrl;
    this.tokenProvider = dependencies.tokenProvider;
  }

  async request<TResponse>(path: string, options: RequestOptions = {}): Promise<TResponse> {
    const token = this.tokenProvider.getToken();
    const headers = new Headers(options.headers ?? {});
    const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;

    headers.set("Accept", "application/json");

    if (options.body !== undefined && !isFormData) {
      headers.set("Content-Type", "application/json");
    }

    if (token !== null && token.trim() !== "") {
      headers.set("Authorization", `Bearer ${token}`);
    }

    const response = await fetch(`${this.baseUrl}${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.body === undefined ? undefined : isFormData ? options.body as FormData : JSON.stringify(options.body)
    });

    const responseBody: unknown = await response.json().catch(() => null);

    if (!response.ok) {
      const errorPayload = isApiErrorPayload(responseBody) ? responseBody : {};
      const errorDetails = [
        typeof errorPayload.code === "string" ? errorPayload.code : null,
        typeof errorPayload.message === "string" ? errorPayload.message : null
      ].filter((detail): detail is string => detail !== null);
      const detailsSuffix = errorDetails.length > 0 ? ` — ${errorDetails.join(": ")}` : "";
      throw new Error(`API request failed: ${response.status} ${response.statusText}${detailsSuffix}`);
    }

    return responseBody as TResponse;
  }
}

