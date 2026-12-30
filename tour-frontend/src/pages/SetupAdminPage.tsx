import { useCallback, useState } from "react";
import { listStageStatuses } from "../api/adminApi";
import { getEdition } from "../api/editionsApi";
import type { Edition } from "../api/types";
import { AsyncContent } from "../components/AsyncContent";
import { CreateEditionForm } from "../components/CreateEditionForm";
import { RiderImportForm } from "../components/RiderImportForm";
import { SettingsForm } from "../components/SettingsForm";
import { useApiData } from "../hooks/useApiData";
import { useEdition, useEditionContext } from "../hooks/useEdition";

/** Riders, settings and the next edition (UI-04, UI-17). */
export function SetupAdminPage() {
  const edition = useEdition();
  const load = useCallback(
    async (signal: AbortSignal) => {
      // Fetched again, because a player saving a team can lock settings at any moment.
      const [current, stages] = await Promise.all([
        getEdition(edition.id, signal),
        listStageStatuses(edition.id, signal)
      ]);
      return { current, finished: stages[stages.length - 1].status === "PUBLISHED" };
    },
    [edition.id]
  );
  const state = useApiData(load);

  return (
    <>
      <h2>Set up edition {edition.year}</h2>
      <AsyncContent state={state}>
        {({ current, finished }) => <Setup key={current.id} initialEdition={current} finished={finished} />}
      </AsyncContent>
    </>
  );
}

function Setup({ initialEdition, finished }: { initialEdition: Edition; finished: boolean }) {
  const { refreshEditions } = useEditionContext();
  const [edition, setEdition] = useState(initialEdition);

  function handleSaved(updated: Edition) {
    setEdition(updated);
    // The other pages use the shared list of editions. If this fails they show the old settings
    // until a reload, which is no reason to report the save itself as failed.
    refreshEditions().catch(() => undefined);
  }

  return (
    <>
      <section>
        <h3>Riders</h3>
        <RiderImportForm edition={edition} />
      </section>
      <section>
        <h3>Settings</h3>
        <SettingsForm edition={edition} onSaved={handleSaved} />
      </section>
      <section>
        <h3>Next edition</h3>
        {finished ? (
          <>
            <p>
              The new edition becomes the active one and copies these settings, except the deadline. Edition{" "}
              {edition.year} becomes read-only, so enter its final results first.
            </p>
            <CreateEditionForm latestYear={edition.year} refreshEditions={refreshEditions} />
          </>
        ) : (
          <p>A new edition can be created once stage 21 of this edition has been published.</p>
        )}
      </section>
    </>
  );
}
