import type { Rider } from "../api/types";
import type { EntryFormValues } from "../entryForm";
import { CLASSIFICATION_LABELS, CLASSIFICATIONS } from "../labels";
import { RiderSelect } from "./RiderSelect";

interface PredictionFieldsProps {
  predictions: EntryFormValues["predictions"];
  riders: Rider[];
  onChange: (predictions: EntryFormValues["predictions"]) => void;
}

/** The three top fives. A rider may be in all three lists, but only once in each (GR-21). */
export function PredictionFields({ predictions, riders, onChange }: PredictionFieldsProps) {
  return (
    <section>
      <h3>Final classification predictions</h3>
      <p>You can choose any rider, also from outside your team.</p>
      <div className="columns">
        {CLASSIFICATIONS.map((classification) => {
          const places = predictions[classification];
          return (
            <section key={classification}>
              <h4>{CLASSIFICATION_LABELS[classification]}</h4>
              <ol>
                {places.map((riderId, index) => (
                  <li key={index}>
                    <RiderSelect
                      label={`${CLASSIFICATION_LABELS[classification]}, place ${index + 1}`}
                      riders={riders}
                      value={riderId}
                      taken={places}
                      onChange={(chosen) =>
                        // The spread copies the other two lists; only this one is replaced
                        onChange({ ...predictions, [classification]: places.with(index, chosen) })
                      }
                    />
                  </li>
                ))}
              </ol>
            </section>
          );
        })}
      </div>
    </section>
  );
}
