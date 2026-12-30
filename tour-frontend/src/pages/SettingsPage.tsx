import { useEdition } from "../hooks/useEdition";
import { formatDutchTime } from "../labels";

/** Read-only settings of the edition. No request is needed: the layout already has them. */
export function SettingsPage() {
  const { settings } = useEdition();
  const { doublePointsStages, entryDeadline } = settings;

  return (
    <>
      <h2>Settings</h2>
      <dl>
        <dt>Entry deadline</dt>
        <dd>{entryDeadline ? formatDutchTime(entryDeadline) : "Not set yet"}</dd>
        <dt>Budget for the two reserves</dt>
        <dd>{settings.reserveBudget}</dd>
        <dt>Nationality for position 11</dt>
        <dd>{settings.position11Nationality}</dd>
        <dt>Double-points stages</dt>
        <dd>{doublePointsStages.length === 0 ? "None" : doublePointsStages.join(", ")}</dd>
      </dl>
    </>
  );
}
