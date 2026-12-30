import type { Rider } from "../api/types";

interface RiderSelectProps {
  /** Name for screen readers, such as "Position 3" */
  label: string;
  /** Riders to choose from */
  riders: Rider[];
  /** ID of the chosen rider, or an empty string */
  value: string;
  /** IDs that are already used in the same list and cannot be chosen again */
  taken: string[];
  onChange: (riderId: string) => void;
}

/**
 * Dropdown for one rider. Typing a rider number jumps to that rider, because each option starts
 * with it.
 *
 * This is a "controlled" input: the chosen value lives in the state of the parent. The parent
 * needs all choices together anyway, to add up values and prevent duplicates.
 */
export function RiderSelect({ label, riders, value, taken, onChange }: RiderSelectProps) {
  return (
    <select aria-label={label} value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">Choose a rider…</option>
      {riders.map((rider) => (
        <option key={rider.id} value={rider.id} disabled={rider.id !== value && taken.includes(rider.id)}>
          {rider.gameNumber} {rider.name} ({rider.nationality}, value {rider.value})
        </option>
      ))}
    </select>
  );
}
