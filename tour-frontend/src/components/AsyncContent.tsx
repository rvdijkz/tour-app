import type { ReactNode } from "react";
import type { ApiData } from "../hooks/useApiData";

interface AsyncContentProps<T> {
  /** The result of `useApiData` */
  state: ApiData<T>;
  /** Renders the data; only called once it has arrived */
  children: (data: T) => ReactNode;
}

/**
 * Shows a loading or error message until data is available.
 *
 * `children` is a function instead of regular JSX, because JSX would be evaluated immediately,
 * when there is no data yet.
 */
export function AsyncContent<T>({ state, children }: AsyncContentProps<T>) {
  if (state.status === "loading") {
    return <p role="status">Loading…</p>;
  }
  if (state.status === "error") {
    return (
      <p role="alert" className="error">
        {state.message}
      </p>
    );
  }
  return <>{children(state.data)}</>;
}
