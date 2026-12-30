import { useCallback, useState } from "react";
import { listRiders } from "../api/editionsApi";
import type { Rider } from "../api/types";
import { AsyncContent } from "../components/AsyncContent";
import { useApiData } from "../hooks/useApiData";
import { useEdition } from "../hooks/useEdition";

type SortField = "gameNumber" | "value" | "nationality";

/** Participating riders, sortable by number, value and country (UI-07). */
export function RidersPage() {
  const edition = useEdition();
  const load = useCallback((signal: AbortSignal) => listRiders(edition.id, signal), [edition.id]);
  const state = useApiData(load);

  return (
    <>
      <h2>Riders</h2>
      <AsyncContent state={state}>
        {(riders) =>
          riders.length === 0 ? <p>No riders have been imported yet.</p> : <RiderTable riders={riders} />
        }
      </AsyncContent>
    </>
  );
}

function RiderTable({ riders }: { riders: Rider[] }) {
  // Only the chosen field is state. The sorted list follows from it, and sorting a few hundred
  // riders on each render is fast enough not to need useMemo.
  const [sortField, setSortField] = useState<SortField>("gameNumber");
  // Sort a copy: sort() changes the array itself, and React data must not be modified.
  const sorted = [...riders].sort((a, b) => compare(a, b, sortField));

  function header(field: SortField, label: string, className?: string) {
    return (
      <th className={className} aria-sort={sortField === field ? "ascending" : undefined}>
        <button type="button" className="sort" onClick={() => setSortField(field)}>
          {label}
          {sortField === field && " ▲"}
        </button>
      </th>
    );
  }

  return (
    <table>
      <thead>
        <tr>
          {header("gameNumber", "Number", "number")}
          <th>Name</th>
          {header("nationality", "Country")}
          {header("value", "Value", "number")}
        </tr>
      </thead>
      <tbody>
        {sorted.map((rider) => (
          <tr key={rider.id}>
            <td className="number">{rider.gameNumber}</td>
            <td>{rider.name}</td>
            <td>{rider.nationality}</td>
            <td className="number">{rider.value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Riders that are equal in the chosen field are ordered by number. */
function compare(a: Rider, b: Rider, field: SortField): number {
  const difference = field === "nationality" ? a.nationality.localeCompare(b.nationality) : a[field] - b[field];
  return difference || a.gameNumber - b.gameNumber;
}
