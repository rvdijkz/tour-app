import { ApiError, requestJson } from "./httpClient";
import type { Me } from "./types";

/** The signed-in account, or null for a visitor. Public pages must keep working without one. */
export async function getMe(signal?: AbortSignal): Promise<Me | null> {
  try {
    return await requestJson<Me>("/me", { signal });
  } catch (error) {
    if (error instanceof ApiError) {
      return null;
    }
    throw error;
  }
}
