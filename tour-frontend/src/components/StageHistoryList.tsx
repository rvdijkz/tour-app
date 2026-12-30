import type { StageHistory } from "../api/types";
import { SCORING_RULE_LABELS } from "../labels";

interface StageHistoryListProps {
  /** Published stages in stage order */
  stages: StageHistory[];
}

/**
 * Points per stage, with the breakdown by rider and rule (SC-14, UI-14).
 *
 * The native `<details>` element handles opening and closing, including by keyboard, so no
 * React state is needed for it.
 */
export function StageHistoryList({ stages }: StageHistoryListProps) {
  if (stages.length === 0) {
    return <p>No stages have been scored yet.</p>;
  }
  return (
    <>
      {stages.map((stage) => (
        <details key={stage.stageNumber}>
          <summary>
            Stage {stage.stageNumber}: {stage.points} points (total {stage.cumulativePoints})
          </summary>
          {stage.riderPoints.length === 0 ? (
            <p>No rider scored in this stage.</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th className="number">Position</th>
                  <th>Rider</th>
                  <th>Reason</th>
                  <th className="number">Points</th>
                </tr>
              </thead>
              <tbody>
                {stage.riderPoints.map((line) => (
                  <tr key={`${line.position}-${line.rule}`}>
                    <td className="number">{line.position}</td>
                    <td>{line.rider.name}</td>
                    <td>{SCORING_RULE_LABELS[line.rule]}</td>
                    <td className="number">{line.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {stage.substitutions.map((substitution) => (
            <p key={substitution.position}>
              {substitution.replacement.name} replaces {substitution.withdrawn.name} in position{" "}
              {substitution.position} and scores from stage {substitution.scoresFromStage}.
            </p>
          ))}
        </details>
      ))}
    </>
  );
}
