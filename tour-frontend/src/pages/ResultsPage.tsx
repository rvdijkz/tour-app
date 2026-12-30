import { useCallback, useState } from "react";
import { getFinalResults, listRiders, listStageResults } from "../api/editionsApi";
import type { FinalResults, PublishedStageResult } from "../api/types";
import { AsyncContent } from "../components/AsyncContent";
import { useApiData } from "../hooks/useApiData";
import { useEdition } from "../hooks/useEdition";
import { CLASSIFICATION_LABELS } from "../labels";

/** Turns an official race number into a readable rider name. */
type RiderName = (raceBibNumber: number) => string;

/** Published stage results and final classifications (UI-18). */
export function ResultsPage() {
  const edition = useEdition();
  const load = useCallback(
    async (signal: AbortSignal) => {
      // Promise.all sends the requests at the same time instead of one after another.
      const [stages, finalResults, riders] = await Promise.all([
        listStageResults(edition.id, signal),
        getFinalResults(edition.id, signal),
        listRiders(edition.id, signal)
      ]);
      const names = new Map(riders.map((rider) => [rider.raceBibNumber, rider.name]));
      const riderName: RiderName = (number) => `${names.get(number) ?? "Unknown rider"} (${number})`;
      return { stages, finalResults, riderName };
    },
    [edition.id]
  );
  const state = useApiData(load);

  return (
    <>
      <h2>Results</h2>
      <AsyncContent state={state}>
        {({ stages, finalResults, riderName }) =>
          stages.length === 0 ? (
            <p>No stage has been published yet.</p>
          ) : (
            <>
              {finalResults && <FinalClassifications results={finalResults} riderName={riderName} />}
              {/* A new key per edition gives a fresh component, so the chosen stage is reset */}
              <StageResults key={edition.id} stages={stages} riderName={riderName} />
            </>
          )
        }
      </AsyncContent>
    </>
  );
}

function FinalClassifications({ results, riderName }: { results: FinalResults; riderName: RiderName }) {
  const lists = [
    { label: CLASSIFICATION_LABELS.GENERAL, riders: results.general },
    { label: CLASSIFICATION_LABELS.POINTS, riders: results.points },
    { label: CLASSIFICATION_LABELS.MOUNTAINS, riders: results.mountains }
  ];
  return (
    <section>
      <h3>Final classifications</h3>
      <div className="columns">
        {lists.map((list) => (
          <section key={list.label}>
            <h4>{list.label}</h4>
            <RiderList riders={list.riders} riderName={riderName} />
          </section>
        ))}
      </div>
      <p>Riders who finished the race: {results.finisherCount}</p>
    </section>
  );
}

function StageResults({ stages, riderName }: { stages: PublishedStageResult[]; riderName: RiderName }) {
  const latest = stages[stages.length - 1];
  const [stageNumber, setStageNumber] = useState(latest.stageNumber);
  const { doublePoints, result } = stages.find((stage) => stage.stageNumber === stageNumber) ?? latest;

  return (
    <section>
      <h3>Stage result</h3>
      <label>
        Stage{" "}
        {/* A select always gives a string, so it is converted back to a number */}
        <select value={stageNumber} onChange={(event) => setStageNumber(Number(event.target.value))}>
          {stages.map((stage) => (
            <option key={stage.stageNumber} value={stage.stageNumber}>
              {stage.stageNumber}
            </option>
          ))}
        </select>
      </label>
      {doublePoints && <span className="badge">Double points</span>}
      <div className="columns">
        <section>
          <h4>Top 20</h4>
          <RiderList riders={result.finishers} riderName={riderName} />
        </section>
        <section>
          <h4>Last five, last rider first</h4>
          <RiderList riders={result.lastFinishers} riderName={riderName} />
        </section>
        <section>
          <h4>Classification leaders</h4>
          <dl>
            <dt>Yellow</dt>
            <dd>{riderName(result.yellowJersey)}</dd>
            <dt>Green</dt>
            <dd>{riderName(result.greenJersey)}</dd>
            <dt>Polka dot</dt>
            <dd>{riderName(result.polkaDotJersey)}</dd>
            <dt>White</dt>
            <dd>{riderName(result.whiteJersey)}</dd>
            <dt>Most combative</dt>
            <dd>{result.mostCombative === undefined ? "Not awarded" : riderName(result.mostCombative)}</dd>
            <dt>Withdrawals</dt>
            <dd>{result.withdrawals.length === 0 ? "None" : result.withdrawals.map(riderName).join(", ")}</dd>
          </dl>
        </section>
      </div>
    </section>
  );
}

function RiderList({ riders, riderName }: { riders: number[]; riderName: RiderName }) {
  return (
    <ol>
      {riders.map((number) => (
        <li key={number}>{riderName(number)}</li>
      ))}
    </ol>
  );
}
