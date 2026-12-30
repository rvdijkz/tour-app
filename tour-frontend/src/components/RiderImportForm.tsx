import { useState } from "react";
import type { FormEvent } from "react";
import { importRiders } from "../api/adminApi";
import type { Edition } from "../api/types";
import { useSubmit } from "../hooks/useSubmit";
import { FeedbackMessage } from "./FeedbackMessage";

/** Uploads the rider list from Excel (UI-04). */
export function RiderImportForm({ edition }: { edition: Edition }) {
  const [file, setFile] = useState<File | null>(null);
  const { submitting, feedback, submit, clearFeedback } = useSubmit();

  if (edition.settings.teamRulesLocked) {
    return <p>Riders can no longer be imported, because a player has already saved a team.</p>;
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (file) {
      void submit(async () => {
        const { importedCount } = await importRiders(edition.id, file);
        return { type: "success", message: `${importedCount} riders imported.` };
      });
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <p>
        Use an .xlsx file with the columns Name, Number, Value and Nationality in the first row. It replaces the
        current list. If one row is wrong, nothing is imported.
      </p>
      <div className="actions">
        {/* React cannot control a file field: for safety, only the user can fill it */}
        <input
          type="file"
          accept=".xlsx"
          aria-label="Excel file"
          onChange={(event) => {
            setFile(event.target.files?.[0] ?? null);
            clearFeedback();
          }}
        />
        <button type="submit" disabled={!file || submitting}>
          Import riders
        </button>
      </div>
      <FeedbackMessage feedback={feedback} />
    </form>
  );
}
