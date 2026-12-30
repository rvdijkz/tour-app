import { useCallback, useState } from "react";
import type { FormEvent } from "react";
import { getFinalInput, listStageStatuses, saveFinalResults } from "../api/adminApi";
import { listRiders } from "../api/editionsApi";
import type { SavedFinalResults } from "../api/types";
import { AsyncContent } from "../components/AsyncContent";
import { FeedbackMessage } from "../components/FeedbackMessage";
import { RiderNumberList } from "../components/RiderNumberInput";
import { useApiData } from "../hooks/useApiData";
import { useEdition } from "../hooks/useEdition";
import { useSubmit } from "../hooks/useSubmit";
import { useUnsavedWarning } from "../hooks/useUnsavedWarning";
import { CLASSIFICATION_LABELS, STATUS_LABELS } from "../labels";
import { toFinalForm, toFinalResults, toRiderNames } from "../resultForm";
import type { FinalFormValues, RiderNames } from "../resultForm";

/** Final top fives and the number of finishers, after stage 21 (UI-15). */
export function FinalAdminPage() {
  const edition = useEdition();
  const load = useCallback(
    async (signal: AbortSignal) => {
      const [stages, riders, saved] = await Promise.all([
        listStageStatuses(edition.id, signal),
        listRiders(edition.id, signal),
        getFinalInput(edition.id, signal)
      ]);
      return { available: stages[stages.length - 1].status === "PUBLISHED", names: toRiderNames(riders), saved };
    },
    [edition.id]
  );
  const state = useApiData(load);

  return (
    <>
      <h2>Enter final results</h2>
      <AsyncContent state={state}>
        {({ available, names, saved }) =>
          available ? (
            <FinalForm key={edition.id} editionId={edition.id} initial={saved} names={names} />
          ) : (
            <p>Final results can be entered once stage 21 has been published.</p>
          )
        }
      </AsyncContent>
    </>
  );
}

interface FinalFormProps {
  editionId: string;
  initial: SavedFinalResults | null;
  names: RiderNames;
}

function FinalForm({ editionId, initial, names }: FinalFormProps) {
  const [saved, setSaved] = useState(initial);
  const [values, setValues] = useState(() => toFinalForm(initial?.input));
  const { submitting, feedback, submit, clearFeedback } = useSubmit();
  const unsaved = JSON.stringify(values) !== JSON.stringify(toFinalForm(saved?.input));
  useUnsavedWarning(unsaved);

  function change(changed: Partial<FinalFormValues>) {
    setValues((current) => ({ ...current, ...changed }));
    clearFeedback();
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void submit(async () => {
      const result = await saveFinalResults(editionId, toFinalResults(values));
      setSaved(result);
      setValues(toFinalForm(result.input));
      return result.status === "PUBLISHED"
        ? { type: "success", message: "The final standings have been published." }
        : { type: "error", message: "The results were saved, but the calculation failed. Save again to retry." };
    });
  }

  return (
    <form onSubmit={handleSubmit}>
      {saved && <p className="notice">Current status: {STATUS_LABELS[saved.status]}.</p>}
      <fieldset disabled={submitting}>
        <p>Use the official race numbers.</p>
        <div className="columns">
          <RiderNumberList
            label={CLASSIFICATION_LABELS.GENERAL}
            values={values.general}
            names={names}
            onChange={(general) => change({ general })}
          />
          <RiderNumberList
            label={CLASSIFICATION_LABELS.POINTS}
            values={values.points}
            names={names}
            onChange={(points) => change({ points })}
          />
          <RiderNumberList
            label={CLASSIFICATION_LABELS.MOUNTAINS}
            values={values.mountains}
            names={names}
            onChange={(mountains) => change({ mountains })}
          />
          <label>
            Riders who finished the race
            <input
              type="number"
              min={0}
              required
              value={values.finisherCount}
              onChange={(event) => change({ finisherCount: event.target.value })}
            />
          </label>
        </div>
        <div className="actions">
          <button type="submit" className="primary">
            Save and calculate
          </button>
          {unsaved && <span>You have unsaved changes.</span>}
        </div>
      </fieldset>
      <FeedbackMessage feedback={feedback} />
    </form>
  );
}
