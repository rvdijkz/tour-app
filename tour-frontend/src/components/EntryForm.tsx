import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router";
import { saveDraft, submitEntry } from "../api/entryApi";
import { ApiError } from "../api/httpClient";
import type { Edition, MyEntry, Problem, Rider } from "../api/types";
import { isSameForm, toEntryData, toFormValues } from "../entryForm";
import type { EntryFormValues } from "../entryForm";
import { formatDutchTime } from "../labels";
import { PredictionFields } from "./PredictionFields";
import { TeamFields } from "./TeamFields";

const SUBMIT_ACTION = "submit";

interface EntryFormProps {
  edition: Edition;
  riders: Rider[];
  /** The entry as it was when the page was opened */
  initialEntry: MyEntry;
}

/** The outcome of the last click on one of the buttons. */
type Feedback = { type: "success"; message: string } | { type: "error"; message: string; errors: Problem["errors"] };

/**
 * Form for the player's own entry.
 *
 * All fields live in one state object in this component rather than in each field, because
 * saving, the budgets and the "unsaved changes" message need them together.
 */
export function EntryForm({ edition, riders, initialEntry }: EntryFormProps) {
  // What the server has, and what is on the screen. The difference is what is still unsaved.
  const [entry, setEntry] = useState(initialEntry);
  // After closing, the accepted entry is what counts, so that is what we show then. The function
  // form makes React calculate this only on the first render.
  const [values, setValues] = useState(() =>
    toFormValues(initialEntry.editable ? initialEntry.draft : (initialEntry.submitted ?? initialEntry.draft))
  );
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const unsaved = entry.editable && !isSameForm(values, toFormValues(entry.draft));

  // Closing the tab is outside React, so the browser has to be told to ask for confirmation.
  // The effect runs again when `unsaved` changes, and the cleanup removes the old listener.
  useEffect(() => {
    if (!unsaved) {
      return;
    }
    const askConfirmation = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", askConfirmation);
    return () => window.removeEventListener("beforeunload", askConfirmation);
  }, [unsaved]);

  function change(changed: Partial<EntryFormValues>) {
    // Passing a function gives the most recent state, even if several changes follow quickly.
    setValues((current) => ({ ...current, ...changed }));
    setFeedback(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    // Without this, the browser would reload the page to send the form itself.
    event.preventDefault();
    // Both buttons send the form; the submitter tells which one was used.
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const submitting = submitter instanceof HTMLButtonElement && submitter.value === SUBMIT_ACTION;

    setSaving(true);
    setFeedback(null);
    try {
      const send = submitting ? submitEntry : saveDraft;
      const saved = await send(edition.id, toEntryData(values));
      setEntry(saved);
      setValues(toFormValues(saved.draft));
      setFeedback({ type: "success", message: submitting ? "Your entry has been submitted." : "Draft saved." });
    } catch (error) {
      setFeedback({
        type: "error",
        message: error instanceof ApiError ? error.message : "The server could not be reached. Nothing was saved.",
        errors: error instanceof ApiError ? error.details?.errors : undefined
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <EntryStatus edition={edition} entry={entry} />

      {/* A disabled fieldset disables every field inside it at once */}
      <fieldset disabled={!entry.editable || saving}>
        <div className="columns">
          <label>
            Your name
            <input
              value={values.playerName}
              maxLength={100}
              onChange={(event) => change({ playerName: event.target.value })}
            />
          </label>
          <label>
            Team name
            <input
              value={values.teamName}
              maxLength={100}
              onChange={(event) => change({ teamName: event.target.value })}
            />
          </label>
          <label>
            Riders who will finish the Tour
            <input
              type="number"
              min={0}
              step={1}
              value={values.predictedFinisherCount}
              onChange={(event) => change({ predictedFinisherCount: event.target.value })}
            />
          </label>
        </div>
        {entry.editable && (
          <p>
            <Link to="../riders" target="_blank">
              Open the sortable rider list in a new tab
            </Link>
          </p>
        )}
        <TeamFields
          team={values.team}
          riders={riders}
          settings={edition.settings}
          onChange={(team) => change({ team })}
        />
        <PredictionFields
          predictions={values.predictions}
          riders={riders}
          onChange={(predictions) => change({ predictions })}
        />
        {entry.editable && (
          <div className="actions">
            <button type="submit">Save draft</button>
            <button type="submit" value={SUBMIT_ACTION} className="primary">
              Definitief indienen
            </button>
            {unsaved && <span>You have unsaved changes.</span>}
          </div>
        )}
      </fieldset>

      {feedback?.type === "success" && <p role="status">{feedback.message}</p>}
      {feedback?.type === "error" && (
        <div role="alert" className="error">
          <p>{feedback.message}</p>
          <ul>
            {feedback.errors?.map((error, index) => (
              <li key={index}>{error.message}</li>
            ))}
          </ul>
        </div>
      )}
      {entry.editable && !unsaved && feedback?.type !== "error" && entry.draftViolations.length > 0 && (
        <section>
          <h3>Needed before you can submit</h3>
          <ul>
            {entry.draftViolations.map((violation, index) => (
              <li key={index}>{violation.message}</li>
            ))}
          </ul>
        </section>
      )}
    </form>
  );
}

/** Explains whether the player takes part, and with which version (GR-24, GR-26). */
function EntryStatus({ edition, entry }: { edition: Edition; entry: MyEntry }) {
  const { entryDeadline } = edition.settings;

  if (!entry.editable) {
    if (edition.active && !entryDeadline) {
      return <p className="notice">Entry opens once the administrator has set the deadline.</p>;
    }
    return (
      <p className="notice">
        {entry.submitted
          ? "Entry is closed. This is your submitted entry."
          : "Entry is closed. You did not submit an entry, so you are not taking part."}
      </p>
    );
  }
  return (
    <div className="notice">
      {entryDeadline && <p>You can change your entry until {formatDutchTime(entryDeadline)}.</p>}
      {entry.submitted && entry.submittedAt ? (
        <p>
          <strong>You are taking part.</strong> Submitted on {formatDutchTime(entry.submittedAt)}.
          {entry.unsubmittedChanges &&
            " Your saved draft is different: the submitted version keeps counting until you submit again."}
        </p>
      ) : (
        <p>
          <strong>You are not taking part yet.</strong> Saving a draft is not enough: use “Definitief indienen” for the
          final submission.
        </p>
      )}
    </div>
  );
}
