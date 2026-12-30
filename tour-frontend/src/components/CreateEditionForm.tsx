import { useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router";
import { createEdition } from "../api/adminApi";
import { useSubmit } from "../hooks/useSubmit";
import { FeedbackMessage } from "./FeedbackMessage";

const FIRST_TOUR_YEAR = 1903;

interface CreateEditionFormProps {
  /** Year of the newest edition, if there is one */
  latestYear?: number;
  refreshEditions: () => Promise<void>;
}

/** Creates an edition and opens its setup page (AD-12). */
export function CreateEditionForm({ latestYear, refreshEditions }: CreateEditionFormProps) {
  const [year, setYear] = useState(String(latestYear === undefined ? new Date().getFullYear() : latestYear + 1));
  const { submitting, feedback, submit } = useSubmit();
  const navigate = useNavigate();

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!window.confirm(`Create edition ${year}? The year cannot be changed or removed afterwards.`)) {
      return;
    }
    void submit(async () => {
      const created = await createEdition(Number(year));
      // Change the URL first. With the first edition, refreshing while still on "/" would trigger
      // the redirect to the standings. The router normally lets React postpone a URL change;
      // flushSync applies it immediately, so that the order is certain.
      await navigate(`/${created.year}/admin/setup`, { flushSync: true });
      await refreshEditions();
      return { type: "success", message: `Edition ${created.year} has been created.` };
    });
  }

  return (
    <form onSubmit={handleSubmit}>
      <div className="actions">
        <label>
          Year
          <input
            type="number"
            required
            min={latestYear === undefined ? FIRST_TOUR_YEAR : latestYear + 1}
            max={9999}
            value={year}
            onChange={(event) => setYear(event.target.value)}
          />
        </label>
        <button type="submit" disabled={submitting}>
          Create edition
        </button>
      </div>
      <FeedbackMessage feedback={feedback} />
    </form>
  );
}
