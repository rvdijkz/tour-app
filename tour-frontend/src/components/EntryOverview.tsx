import type { PlayerDetail, PublicEntry } from "../api/types";
import { CLASSIFICATION_LABELS, CLASSIFICATIONS, positionRole } from "../labels";

interface EntryOverviewProps {
  /** The accepted entry of the player */
  entry: PublicEntry;
  /** Used for the points earned per rider and per prediction */
  detail: PlayerDetail;
}

/** The submitted team and predictions, with the points they have earned so far. */
export function EntryOverview({ entry, detail }: EntryOverviewProps) {
  // Calculated during rendering rather than kept in state: it follows entirely from the props,
  // so a separate state could only get out of step with them.
  const pointsByRider = new Map<string, number>();
  for (const line of detail.stages.flatMap((stage) => stage.riderPoints)) {
    pointsByRider.set(line.rider.id, (pointsByRider.get(line.rider.id) ?? 0) + line.points);
  }

  function predictionPoints(classification: string, place: number): number | undefined {
    const score = detail.predictionPoints.find(
      (candidate) => candidate.classification === classification && candidate.predictedPlace === place
    );
    return score && score.basePoints + score.exactPlaceBonus;
  }

  return (
    <>
      <h3>Team</h3>
      <table>
        <thead>
          <tr>
            <th className="number">Position</th>
            <th>Rider</th>
            <th>Country</th>
            <th>Role</th>
            <th className="number">Value</th>
            <th className="number">Points</th>
          </tr>
        </thead>
        <tbody>
          {entry.team.map(({ position, rider }) => (
            <tr key={position}>
              <td className="number">{position}</td>
              <td>{rider.name}</td>
              <td>{rider.nationality}</td>
              <td>{positionRole(position)}</td>
              <td className="number">{rider.value}</td>
              <td className="number">{pointsByRider.get(rider.id) ?? 0}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3>Predictions</h3>
      <p>Predicted number of finishers: {entry.predictedFinisherCount}</p>
      <div className="columns">
        {CLASSIFICATIONS.map((classification) => (
          <section key={classification}>
            <h4>{CLASSIFICATION_LABELS[classification]}</h4>
            <ol>
              {entry.predictions
                .filter((prediction) => prediction.classification === classification)
                .map(({ place, rider }) => {
                  const points = predictionPoints(classification, place);
                  return (
                    <li key={place}>
                      {rider.name}
                      {points !== undefined && ` (${points} points)`}
                    </li>
                  );
                })}
            </ol>
          </section>
        ))}
      </div>
    </>
  );
}
