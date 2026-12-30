import { useCallback } from "react";
import { listRiders } from "../api/editionsApi";
import { getMyEntry } from "../api/entryApi";
import { AsyncContent } from "../components/AsyncContent";
import { EntryForm } from "../components/EntryForm";
import { useApiData } from "../hooks/useApiData";
import { useEdition } from "../hooks/useEdition";

/** The player's own team and predictions (UI-03, UI-09, UI-10). */
export function EntryPage() {
  const edition = useEdition();
  const load = useCallback(
    async (signal: AbortSignal) => {
      const [entry, riders] = await Promise.all([getMyEntry(edition.id, signal), listRiders(edition.id, signal)]);
      return { entry, riders };
    },
    [edition.id]
  );
  const state = useApiData(load);

  return (
    <>
      <h2>My entry</h2>
      <AsyncContent state={state}>
        {({ entry, riders }) => (
          // The form copies the entry into its own state once. The key makes React start a new
          // form for another edition instead of keeping the old values.
          <EntryForm key={edition.id} edition={edition} riders={riders} initialEntry={entry} />
        )}
      </AsyncContent>
    </>
  );
}
