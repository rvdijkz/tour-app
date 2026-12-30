import { useCallback } from "react";
import { Link, useParams } from "react-router";
import { getPlayerDetail } from "../api/editionsApi";
import { AsyncContent } from "../components/AsyncContent";
import { EntryOverview } from "../components/EntryOverview";
import { StageHistoryList } from "../components/StageHistoryList";
import { useApiData } from "../hooks/useApiData";
import { useEdition } from "../hooks/useEdition";

/** Team, predictions, points and stage history of one participant (UI-08, UI-14). */
export function PlayerPage() {
  const edition = useEdition();
  const { playerId = "" } = useParams();
  const load = useCallback(
    (signal: AbortSignal) => getPlayerDetail(edition.id, playerId, signal),
    [edition.id, playerId]
  );
  const state = useApiData(load);

  return (
    <>
      <p>
        <Link to={`/${edition.year}/standings`}>← Back to standings</Link>
      </p>
      <AsyncContent state={state}>
        {(detail) =>
          detail === null ? (
            <p>This player is not available. Entries become public after the entry deadline.</p>
          ) : (
            <>
              <h2>{detail.participant.teamName}</h2>
              <p>
                {detail.participant.playerName}
                {detail.rank !== undefined && `, rank ${detail.rank}`}, {detail.totalPoints} points
              </p>
              <h3>Stage history</h3>
              <StageHistoryList stages={detail.stages} />
              {detail.entry && <EntryOverview entry={detail.entry} detail={detail} />}
            </>
          )
        }
      </AsyncContent>
    </>
  );
}
