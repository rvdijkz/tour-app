import type { RiderNames } from "../resultForm";

interface RiderNumberInputProps {
  /** Name of the field, also for screen readers */
  label: string;
  /** Whether the label is visible; list items already have a number in front of them */
  showLabel?: boolean;
  value: string;
  names: RiderNames;
  required?: boolean;
  onChange: (value: string) => void;
}

/**
 * Field for an official race number that immediately shows whose number it is, so that typing
 * errors stand out. The name follows from the props, so no state is needed.
 */
export function RiderNumberInput({
  label,
  showLabel,
  value,
  names,
  required = true,
  onChange
}: RiderNumberInputProps) {
  const name = value === "" ? "" : (names.get(Number(value)) ?? "Unknown number");
  return (
    <label className="rider-number">
      {showLabel && <span>{label}</span>}
      <input
        type="number"
        min={1}
        aria-label={label}
        required={required}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <small>{name}</small>
    </label>
  );
}

interface RiderNumberListProps {
  label: string;
  values: string[];
  names: RiderNames;
  onChange: (values: string[]) => void;
}

/** Ordered list of race numbers, such as a top five. */
export function RiderNumberList({ label, values, names, onChange }: RiderNumberListProps) {
  return (
    <section>
      <h4>{label}</h4>
      <ol>
        {values.map((value, index) => (
          <li key={index}>
            <RiderNumberInput
              label={`${label}, ${index + 1}`}
              value={value}
              names={names}
              onChange={(changed) => onChange(values.with(index, changed))}
            />
          </li>
        ))}
      </ol>
    </section>
  );
}
