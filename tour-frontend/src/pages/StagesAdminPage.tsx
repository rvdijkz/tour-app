import { useCallback, useState } from "react";
import { getStageInput, listStageStatuses } from "../api/adminApi";
import { listRiders } from "../api/editionsApi";
import type { StageStatus } from "../api/types";
import { AsyncContent } from "../components/AsyncContent";
import { StageForm } from "../components/StageForm";
import { useApiData } from "../hooks/useApiData";
import { useEdition } from "../hooks/useEdition";
import { confirmLeaving } from "../hooks/useUnsavedWarning";
import { STATUS_LABELS } from "../labels";
import { toRiderNames } from "../resultForm";
import type { RiderNames } from "../resultForm";

/** Entering and correcting stage results (UI-05). */
export function StagesAdminPage() {
  const edition = useEdition();
  const load = useCallback(
    async (signal: AbortSignal) => {
      const [stages, riders] = await Promise.all([
        listStageStatuses(edition.id, signal),
        listRiders(edition.id, signal)
      ]);
      return { stages, names: toRiderNames(riders) };
    },
    [edition.id]
  );
  const state = useApiData(load);

  return (
    <>
      <h2>Enter stage results</h2>
      <AsyncContent state={state}>
        {({ stages, names }) =>
          stages.some((stage) => stage.editable) ? (
            <StageEntry editionId={edition.id} initialStages={stages} names={names} />
          ) : (
            <p>Stage results can be entered after the entry deadline.</p>
          )
        }
      </AsyncContent>
    </>
  );
}

interface StageEntryProps {
  editionId: string;
  initialStages: StageStatus[];
  names: RiderNames;
}

function StageEntry({ editionId, initialStages, names }: StageEntryProps) {
  const [stages, setStages] = useState(initialStages);
  // Start with the stage that needs attention: the last one that can be edited.
  const [stageNumber, setStageNumber] = useState(
    () => initialStages.findLast((stage) => stage.editable)?.stageNumber ?? 1
  );
  const [unsaved, setUnsaved] = useState(false);
  const stage = stages[stageNumber - 1];

  // Always asks for the saved input, also for a new stage. If this depended on the status, the
  // form would be loaded again right after saving and its message would disappear.
  const load = useCallback(
    (signal: AbortSignal) => getStageInput(editionId, stageNumber, signal),
    [editionId, stageNumber]
  );
  const savedInput = useApiData(load);

  function chooseStage(chosen: number) {
    // Choosing a stage does not change the URL, so the router cannot warn about this.
    if (confirmLeaving(unsaved)) {
      setUnsaved(false);
      setStageNumber(chosen);
    }
  }

  return (
    <>
      <label>
        Stage{" "}
        <select value={stageNumber} onChange={(event) => chooseStage(Number(event.target.value))}>
          {stages.map((candidate) => (
            <option
              key={candidate.stageNumber}
              value={candidate.stageNumber}
              disabled={!candidate.editable && !candidate.status}
            >
              {candidate.stageNumber}
              {candidate.status && ` (${STATUS_LABELS[candidate.status]})`}
            </option>
          ))}
        </select>
      </label>
      {stage.doublePoints && <span className="badge">Double points</span>}
      <AsyncContent state={savedInput}>
        {(saved) => (
          <StageForm
            key={stageNumber}
            editionId={editionId}
            stage={stage}
            savedInput={saved?.input}
            names={names}
            onCalculated={async () => setStages(await listStageStatuses(editionId))}
            onUnsavedChange={setUnsaved}
          />
        )}
      </AsyncContent>
    </>
  );
}
