import { useEffect, useState } from "react";
import { ApiError } from "../api/httpClient";

/**
 * The three situations a page can be in while fetching data. Because `status` differs per
 * situation, TypeScript only allows access to `data` after checking for "success".
 */
export type ApiData<T> =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "success"; data: T };

/** A function that fetches something and can be cancelled. */
export type Loader<T> = (signal: AbortSignal) => Promise<T>;

/**
 * Fetches data when a component appears, and again whenever `load` changes.
 *
 * Why a custom hook: every page needs the same loading, error and cancel logic. A hook lets
 * them share it while each component still has its own separate state.
 *
 * Important: `load` is in the dependency array, and React compares it by reference. A function
 * written inline is new on every render, which would cause an endless loop of requests. Pass a
 * function defined outside the component, or wrap it in `useCallback`.
 */
export function useApiData<T>(load: Loader<T>): ApiData<T> {
  // We remember which loader produced the result, to recognise an outdated one below.
  const [result, setResult] = useState<{ load: Loader<T>; value: ApiData<T> } | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    load(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setResult({ load, value: { status: "success", data } });
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setResult({ load, value: { status: "error", message: toMessage(error) } });
        }
      });

    // React runs this before the next effect and when the component disappears. Without it, a
    // slow answer for the previous page could overwrite the data of the current one.
    return () => controller.abort();
  }, [load]);

  // After navigating, the old result is still in state during the first render. Showing it would
  // briefly display, for example, the wrong player.
  return result?.load === load ? result.value : { status: "loading" };
}

function toMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : "The server could not be reached. Please try again later.";
}
