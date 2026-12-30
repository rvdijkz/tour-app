import { useCallback } from "react";
import { Link } from "react-router";
import { getStandings, listParticipants } from "../api/editionsApi";
import type { Participant, Standings } from "../api/types";
import { AsyncContent } from "../components/AsyncContent";
import { useApiData } from "../hooks/useApiData";
import { useEdition } from "../hooks/useEdition";

/** Last published standings (UI-06), or the participants as long as nothing has been scored. */
export function StandingsPage() {
  const edition = useEdition();
  // useCallback returns the same function until the edition changes, so useApiData fetches once
  // per edition instead of on every render.
  const load = useCallback(
    async (signal: AbortSignal) => {
      const [standings, participants] = await Promise.all([
        getStandings(edition.id, signal),
        listParticipants(edition.id, signal)
      ]);
      return { standings, participants };
    },
    [edition.id]
  );
  const state = useApiData(load);

  return (
    <AsyncContent state={state}>
      {({ standings, participants }) =>
        standings.throughStage === undefined ? (
          <ParticipantList participants={participants} />
        ) : (
          <StandingsTable standings={standings} />
        )
      }
    </AsyncContent>
  );
}

function StandingsTable({ standings }: { standings: Standings }) {
  return (
    <>
      <h2>{standings.finalStandings ? "Final standings" : `Standings after stage ${standings.throughStage}`}</h2>
      {standings.rows.length === 0 ? (
        <p>This edition has no participants.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th className="number">Rank</th>
              <th>Team</th>
              <th>Player</th>
              <th className="number">Points</th>
            </tr>
          </thead>
          <tbody>
            {standings.rows.map((row) => (
              <tr key={row.playerId}>
                <td className="number">{row.rank}</td>
                <td>
                  <Link to={`../players/${row.playerId}`}>{row.teamName}</Link>
                </td>
                <td>{row.playerName}</td>
                <td className="number">{row.points}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

function ParticipantList({ participants }: { participants: Participant[] }) {
  return (
    <>
      <h2>Standings</h2>
      <p>No stage has been published yet.</p>
      {participants.length === 0 ? (
        <p>Teams become visible here after the entry deadline.</p>
      ) : (
        <>
          <h3>Participants</h3>
          <ul>
            {participants.map((participant) => (
              <li key={participant.playerId}>
                <Link to={`../players/${participant.playerId}`}>{participant.teamName}</Link> (
                {participant.playerName})
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
