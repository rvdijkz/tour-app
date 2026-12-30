import { useState } from "react";
import type { FormEvent } from "react";
import { retryStage, saveStage } from "../api/adminApi";
import type { StageInput, StageStatus } from "../api/types";
import { useSubmit } from "../hooks/useSubmit";
import type { Feedback } from "../hooks/useSubmit";
import { useUnsavedWarning } from "../hooks/useUnsavedWarning";
import { splitNumbers, toStageForm, toStageInput } from "../resultForm";
import type { RiderNames, StageFormValues } from "../resultForm";
import { FeedbackMessage } from "./FeedbackMessage";
import { RiderNumberInput, RiderNumberList } from "./RiderNumberInput";

interface StageFormProps {
  editionId: string;
  stage: StageStatus;
  /** The input saved earlier, if any */
  savedInput?: StageInput;
  names: RiderNames;
  /** Called after every save or retry, because the status of other stages may change too */
  onCalculated: () => Promise<void>;
  /** Tells the page whether switching to another stage would lose changes */
  onUnsavedChange: (unsaved: boolean) => void;
}

type JerseyField = "yellowJersey" | "greenJersey" | "polkaDotJersey" | "whiteJersey";

const JERSEYS: { field: JerseyField; label: string }[] = [
  { field: "yellowJersey", label: "Yellow" },
  { field: "greenJersey", label: "Green" },
  { field: "polkaDotJersey", label: "Polka dot" },
  { field: "whiteJersey", label: "White" }
];

/** Input for one stage, with Save and calculate and Retry (UI-05). */
export function StageForm({ editionId, stage, savedInput, names, onCalculated, onUnsavedChange }: StageFormProps) {
  const [saved, setSaved] = useState(() => toStageForm(savedInput));
  const [values, setValues] = useState(saved);
  const { submitting, feedback, submit, clearFeedback } = useSubmit();
  const unsaved = JSON.stringify(values) !== JSON.stringify(saved);
  const needsCalculation = stage.status === "PENDING" || stage.status === "FAILED";
  useUnsavedWarning(unsaved);

  function change(changed: Partial<StageFormValues>) {
    const next = { ...values, ...changed };
    setValues(next);
    onUnsavedChange(JSON.stringify(next) !== JSON.stringify(saved));
    clearFeedback();
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void submit(async () => {
      const result = await saveStage(editionId, stage.stageNumber, toStageInput(values));
      setSaved(values);
      onUnsavedChange(false);
      await onCalculated();
      return toFeedback(result);
    });
  }

  function handleRetry() {
    void submit(async () => {
      const result = await retryStage(editionId, stage.stageNumber);
      await onCalculated();
      return toFeedback(result);
    });
  }

  return (
    <form onSubmit={handleSubmit}>
      {needsCalculation && (
        <div className="notice">
          <p>
            <strong>This result is saved but not published.</strong> The standings still show the previous outcome, and
            the next stage stays locked.
          </p>
          <button type="button" onClick={handleRetry} disabled={submitting || unsaved || !stage.editable}>
            Retry calculation
          </button>
        </div>
      )}
      {!stage.editable && <p>This stage cannot be edited: only the latest saved stage and the next one can.</p>}

      <fieldset disabled={!stage.editable || submitting}>
        <p>Use the official race numbers.</p>
        <div className="columns">
          <RiderNumberList
            label="Top 20"
            values={values.finishers}
            names={names}
            onChange={(finishers) => change({ finishers })}
          />
          <div>
            <RiderNumberList
              label="Last five, last rider first"
              values={values.lastFinishers}
              names={names}
              onChange={(lastFinishers) => change({ lastFinishers })}
            />
            <h4>Classification leaders after this stage</h4>
            {JERSEYS.map(({ field, label }) => (
              <RiderNumberInput
                key={field}
                label={label}
                showLabel
                value={values[field]}
                names={names}
                onChange={(value) => change({ [field]: value })}
              />
            ))}
            <h4>Only if applicable</h4>
            <RiderNumberInput
              label="Most combative"
              showLabel
              required={false}
              value={values.mostCombative}
              names={names}
              onChange={(mostCombative) => change({ mostCombative })}
            />
            <label>
              Withdrawals, separated by commas
              <input
                pattern="[0-9 ,;]*"
                title="Race numbers separated by commas"
                value={values.withdrawals}
                onChange={(event) => change({ withdrawals: event.target.value })}
              />
              <small>
                {splitNumbers(values.withdrawals)
                  .map((number) => names.get(number) ?? "Unknown number")
                  .join(", ")}
              </small>
            </label>
          </div>
        </div>
        {stage.editable && (
          <div className="actions">
            <button type="submit" className="primary">
              Save and calculate
            </button>
            {unsaved && <span>You have unsaved changes.</span>}
          </div>
        )}
      </fieldset>
      <FeedbackMessage feedback={feedback} />
    </form>
  );
}

/** A successful request only means that the input was saved; the status tells the rest. */
function toFeedback(result: StageStatus): Feedback {
  return result.status === "PUBLISHED"
    ? { type: "success", message: `Stage ${result.stageNumber} has been calculated and published.` }
    : { type: "error", message: "The result was saved, but the calculation failed. Use Retry calculation." };
}
