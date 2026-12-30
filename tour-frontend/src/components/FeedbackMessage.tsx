import type { Feedback } from "../hooks/useSubmit";

/**
 * Result of the last action. The roles make screen readers announce the message when it appears;
 * "alert" interrupts, "status" waits.
 */
export function FeedbackMessage({ feedback }: { feedback: Feedback | null }) {
  if (!feedback) {
    return null;
  }
  if (feedback.type === "success") {
    return <p role="status">{feedback.message}</p>;
  }
  return (
    <div role="alert" className="error">
      <p>{feedback.message}</p>
      <ul>
        {feedback.errors?.map((error, index) => (
          <li key={index}>
            {error.row !== undefined && `Row ${error.row}, ${error.field}: `}
            {error.message}
          </li>
        ))}
      </ul>
    </div>
  );
}
