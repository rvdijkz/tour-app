import { useState } from "react";
import { ApiError } from "../api/httpClient";
import type { Problem } from "../api/types";

/** The outcome of the last action, to be shown by `FeedbackMessage`. */
export type Feedback = { type: "success" | "error"; message: string; errors?: Problem["errors"] };

/**
 * Runs an action that changes something on the server, and keeps track of its progress.
 *
 * This is separate from `useApiData`: loading happens by itself when a page appears, while
 * saving starts with a click. It therefore needs no effect, only a function to call.
 */
export function useSubmit() {
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  /** The action returns the message to show; when it throws, the error is shown instead. */
  async function submit(action: () => Promise<Feedback>) {
    setSubmitting(true);
    setFeedback(null);
    try {
      setFeedback(await action());
    } catch (error) {
      setFeedback(
        error instanceof ApiError
          ? { type: "error", message: error.message, errors: error.details?.errors }
          : { type: "error", message: "The server could not be reached. Reload the page to see what was saved." }
      );
    } finally {
      setSubmitting(false);
    }
  }

  return { submitting, feedback, submit, clearFeedback: () => setFeedback(null) };
}
