import { useState } from "react";
import type { FormEvent } from "react";
import { updateSettings } from "../api/adminApi";
import type { Edition, SettingsChange } from "../api/types";
import { fromDutchClock, toDutchClock } from "../dutchTime";
import { useSubmit } from "../hooks/useSubmit";
import { useUnsavedWarning } from "../hooks/useUnsavedWarning";
import { FINAL_STAGE } from "../labels";
import { FeedbackMessage } from "./FeedbackMessage";

interface SettingsFormProps {
  edition: Edition;
  /** Called with the edition as the server returned it after saving */
  onSaved: (edition: Edition) => void;
}

function toValues({ settings }: Edition) {
  return {
    deadline: settings.entryDeadline ? toDutchClock(settings.entryDeadline) : "",
    reserveBudget: String(settings.reserveBudget),
    nationality: settings.position11Nationality,
    doublePointsStages: settings.doublePointsStages
  };
}

/** Settings of the active edition, explaining which rule has locked a field (AD-22 to AD-25). */
export function SettingsForm({ edition, onSaved }: SettingsFormProps) {
  const { settings } = edition;
  const saved = toValues(edition);
  const [values, setValues] = useState(saved);
  const { submitting, feedback, submit, clearFeedback } = useSubmit();
  const unsaved = JSON.stringify(values) !== JSON.stringify(saved);
  useUnsavedWarning(unsaved);

  // Double points lock when the deadline is first reached, so this also tells that it has passed.
  const deadlineLocked = settings.doublePointsLocked && !settings.reopeningAllowed;

  function change(changed: Partial<typeof values>) {
    setValues((current) => ({ ...current, ...changed }));
    clearFeedback();
  }

  function toggleStage(stage: number) {
    const stages = values.doublePointsStages;
    change({
      doublePointsStages: stages.includes(stage)
        ? stages.filter((candidate) => candidate !== stage)
        : [...stages, stage].sort((a, b) => a - b)
    });
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void submit(async () => {
      // Only send what changed, so an untouched field cannot cause an error.
      const request: SettingsChange = {};
      if (values.deadline !== saved.deadline) {
        const deadline = fromDutchClock(values.deadline);
        if (deadline === null) {
          return { type: "error", message: "The deadline is not a valid date and time." };
        }
        request.entryDeadline = deadline;
      }
      if (values.reserveBudget !== saved.reserveBudget) {
        request.reserveBudget = Number(values.reserveBudget);
      }
      if (values.nationality !== saved.nationality) {
        request.position11Nationality = values.nationality;
      }
      if (values.doublePointsStages.join() !== saved.doublePointsStages.join()) {
        request.doublePointsStages = values.doublePointsStages;
      }
      const updated = await updateSettings(edition.id, request);
      onSaved(updated);
      setValues(toValues(updated));
      return { type: "success", message: "Settings saved." };
    });
  }

  return (
    <form onSubmit={handleSubmit}>
      <fieldset disabled={submitting}>
        <div className="columns">
          <label>
            Entry deadline (Dutch time)
            <input
              type="datetime-local"
              disabled={deadlineLocked}
              required={settings.entryDeadline !== undefined}
              value={values.deadline}
              onChange={(event) => change({ deadline: event.target.value })}
            />
          </label>
          <label>
            Budget for the two reserves
            <input
              type="number"
              min={0}
              required
              disabled={settings.teamRulesLocked}
              value={values.reserveBudget}
              onChange={(event) => change({ reserveBudget: event.target.value })}
            />
          </label>
          <label>
            Nationality for position 11
            <input
              required
              pattern="[A-Za-z]{3}"
              title="Three-letter country code, such as FRA"
              disabled={settings.teamRulesLocked}
              value={values.nationality}
              onChange={(event) => change({ nationality: event.target.value.toUpperCase() })}
            />
          </label>
        </div>
        {!settings.entryDeadline && <p>Players can only enter a team once the deadline has been set.</p>}
        {settings.reopeningAllowed && !settings.entryOpen && (
          <p>The deadline has passed. You can reopen entry with a new one, until a stage result is saved.</p>
        )}
        {deadlineLocked && <p>The deadline is final, because a stage result has been saved.</p>}
        {settings.teamRulesLocked && <p>The budget and nationality are locked, because a team has been saved.</p>}

        <fieldset disabled={settings.doublePointsLocked}>
          <legend>Double-points stages</legend>
          <div className="checkboxes">
            {Array.from({ length: FINAL_STAGE }, (_, index) => index + 1).map((stage) => (
              <label key={stage}>
                <input
                  type="checkbox"
                  checked={values.doublePointsStages.includes(stage)}
                  onChange={() => toggleStage(stage)}
                />
                {stage}
              </label>
            ))}
          </div>
        </fieldset>
        {settings.doublePointsLocked && <p>These are locked, because the entry deadline has been reached.</p>}
        <div className="actions">
          <button type="submit" className="primary" disabled={!unsaved}>
            Save settings
          </button>
        </div>
      </fieldset>
      <FeedbackMessage feedback={feedback} />
    </form>
  );
}
