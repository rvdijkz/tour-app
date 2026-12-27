import { useEffect, useMemo, useState } from "react";
import type { AdminStageResultResponse, RiderSummary } from "../api/types";
import type { TourApiClient } from "../api/tourApiClient";
import {
  createEmptyStageResultForm,
  FIRST_LAST_FIVE_PLACE,
  JERSEY_LEADER_FIELDS,
  stageResultFormFromResponse,
  STAGE_RESULT_FINISHER_COUNT,
  STAGE_RESULT_LAST_FIVE_COUNT,
  validateStageResultForm,
  type JerseyLeaderField,
  type StageResultForm
} from "./stageResultPresentation";

type StageFeedback = { message: string; kind: "info" | "error" };

type StageResultAdminProps = {
  editionId: number;
  currentStage: number;
  riders: RiderSummary[];
  apiClient: TourApiClient;
  onStagePublished: (stageNumber: number) => void;
};

const FINAL_STAGE_NUMBER = 21;
const FIRST_STAGE_NUMBER = 1;

function isNotFoundError(error: unknown): boolean {
  return error instanceof Error && error.message.includes("404");
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unknown error";
}

function StageBibSelect({
  label,
  value,
  riders,
  onChange,
  disabled = false
}: {
  label: string;
  value: string;
  riders: RiderSummary[];
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  return (
    <label className="rider-filter stage-result__bib-field">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled}>
        <option value="">Select rider</option>
        {riders.map((rider) => (
          <option value={rider.raceBibNumber} key={rider.riderId}>
            {rider.raceBibNumber} — {rider.name}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function StageResultAdmin({
  editionId,
  currentStage: initialCurrentStage,
  riders,
  apiClient,
  onStagePublished
}: StageResultAdminProps) {
  const [currentStage, setCurrentStage] = useState(Math.max(FIRST_STAGE_NUMBER, initialCurrentStage));
  const [selectedStage, setSelectedStage] = useState(Math.max(FIRST_STAGE_NUMBER, initialCurrentStage));
  const [stageResults, setStageResults] = useState<Record<number, AdminStageResultResponse | null>>({});
  const [form, setForm] = useState<StageResultForm>(createEmptyStageResultForm);
  const [feedback, setFeedback] = useState<StageFeedback | null>(null);
  const [isLoadingStages, setIsLoadingStages] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const latestSavedStage = Math.max(
    0,
    ...Object.entries(stageResults)
      .filter(([, result]) => result !== null)
      .map(([stageNumber]) => Number(stageNumber))
  );
  const latestSavedResult = stageResults[latestSavedStage] ?? null;
  const isLatestStagePending = latestSavedResult?.state === "PENDING_CALCULATION";
  const candidateStages = useMemo(() => {
    if (isLatestStagePending) return [latestSavedStage];
    return Array.from(new Set([currentStage, latestSavedStage].filter((stage) => stage >= 1 && stage <= FINAL_STAGE_NUMBER)));
  }, [currentStage, isLatestStagePending, latestSavedStage]);
  const selectedResult = stageResults[selectedStage] ?? null;
  const availableRaceBibs = useMemo(() => new Set(riders.map((rider) => rider.raceBibNumber)), [riders]);
  const validation = useMemo(() => validateStageResultForm(form, availableRaceBibs), [availableRaceBibs, form]);
  const hasUnsavedChanges = selectedResult !== null && JSON.stringify(form) !== JSON.stringify(stageResultFormFromResponse(selectedResult));

  useEffect(() => {
    const nextStage = Math.max(FIRST_STAGE_NUMBER, initialCurrentStage);
    setCurrentStage(nextStage);
    setSelectedStage(nextStage);
    setStageResults({});
    setForm(createEmptyStageResultForm());
  }, [editionId, initialCurrentStage]);

  useEffect(() => {
    let cancelled = false;
    setIsLoadingStages(true);

    const stagesToLoad = [currentStage, currentStage - 1].filter(
      (stageNumber) => stageNumber >= 1 && stageNumber <= FINAL_STAGE_NUMBER
    );
    const loadCandidate = async (stageNumber: number): Promise<[number, AdminStageResultResponse | null]> => {
      try {
        return [stageNumber, await apiClient.getAdminStageResult(editionId, stageNumber)];
      } catch (error) {
        if (isNotFoundError(error)) return [stageNumber, null];
        throw error;
      }
    };

    void Promise.all(stagesToLoad.map(loadCandidate))
      .then((loadedResults) => {
        if (cancelled) return;
        const results = Object.fromEntries(loadedResults) as Record<number, AdminStageResultResponse | null>;
        setStageResults(results);
        const latestStageNumber = Math.max(
          0,
          ...Object.entries(results)
            .filter(([, result]) => result !== null)
            .map(([stageNumber]) => Number(stageNumber))
        );
        const activeStage = results[latestStageNumber]?.state === "PENDING_CALCULATION" ? latestStageNumber : currentStage;
        setSelectedStage(activeStage);
        const result = results[activeStage] ?? null;
        setForm(result === null ? createEmptyStageResultForm() : stageResultFormFromResponse(result));
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setFeedback({ message: `Failed to load stage input: ${getErrorMessage(error)}`, kind: "error" });
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingStages(false);
      });

    return () => {
      cancelled = true;
    };
  }, [apiClient, currentStage, editionId]);

  const selectStage = (stageNumber: number) => {
    setSelectedStage(stageNumber);
    const result = stageResults[stageNumber] ?? null;
    setForm(result === null ? createEmptyStageResultForm() : stageResultFormFromResponse(result));
    setFeedback(null);
  };

  const updateFinisher = (index: number, value: string) => {
    setForm((previous) => ({
      ...previous,
      finishers: previous.finishers.map((raceBib, itemIndex) => itemIndex === index ? value : raceBib)
    }));
  };

  const updateLastFive = (index: number, value: string) => {
    setForm((previous) => ({
      ...previous,
      lastFive: previous.lastFive.map((raceBib, itemIndex) => itemIndex === index ? value : raceBib)
    }));
  };

  const updateJerseyLeader = (field: JerseyLeaderField, value: string) => {
    setForm((previous) => ({ ...previous, jerseyLeaders: { ...previous.jerseyLeaders, [field]: value } }));
  };

  const applyCalculationResult = (
    stageNumber: number,
    savedResult: AdminStageResultResponse,
    status: "SUCCESS" | "FAILED"
  ) => {
    if (status !== "SUCCESS") {
      setStageResults((previous) => ({ ...previous, [stageNumber]: savedResult }));
      setFeedback({
        message: "Calculation failed. The saved input is retained; retry calculation or submit a valid correction.",
        kind: "error"
      });
      return;
    }

    const publishedResult: AdminStageResultResponse = {
      ...savedResult,
      state: "PUBLISHED",
      calculatedAt: savedResult.calculatedAt
    };
    setStageResults((previous) => ({ ...previous, [stageNumber]: publishedResult }));
    setFeedback({ message: `Stage ${stageNumber} calculated and published.`, kind: "info" });

    if (stageNumber === currentStage && stageNumber < FINAL_STAGE_NUMBER) {
      setCurrentStage(stageNumber + 1);
      setSelectedStage(stageNumber + 1);
      setForm(createEmptyStageResultForm());
    } else if (stageNumber === latestSavedStage && stageNumber !== currentStage) {
      setSelectedStage(currentStage);
      setForm(stageResults[currentStage] == null ? createEmptyStageResultForm() : stageResultFormFromResponse(stageResults[currentStage]));
    }
    onStagePublished(stageNumber);
  };

  const retryCalculation = async (savedResult: AdminStageResultResponse) => {
    setIsSubmitting(true);
    setFeedback(null);
    try {
      const calculation = await apiClient.calculateStage(editionId, savedResult.stageNumber);
      applyCalculationResult(savedResult.stageNumber, savedResult, calculation.status);
    } catch (error) {
      setFeedback({
        message: `Retry calculation failed: ${getErrorMessage(error)}. The saved input remains available for another retry.`,
        kind: "error"
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const saveAndCalculate = async () => {
    if (validation.request === null) {
      setFeedback({ message: validation.error ?? "Complete all required stage input.", kind: "error" });
      return;
    }

    setIsSubmitting(true);
    setFeedback(null);
    try {
      const savedResult = selectedResult === null
        ? await apiClient.saveStageResult(editionId, selectedStage, validation.request)
        : await apiClient.correctStageResult(editionId, selectedStage, validation.request);
      setStageResults((previous) => ({ ...previous, [selectedStage]: savedResult }));
      setForm(stageResultFormFromResponse(savedResult));

      try {
        const calculation = await apiClient.calculateStage(editionId, selectedStage);
        applyCalculationResult(selectedStage, savedResult, calculation.status);
      } catch (error) {
        setFeedback({
          message: `Input saved, but calculation failed: ${getErrorMessage(error)}. Retry calculation uses this saved input.`,
          kind: "error"
        });
      }
    } catch (error) {
      setFeedback({ message: `Stage input was not saved: ${getErrorMessage(error)}`, kind: "error" });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="panel stage-result" aria-labelledby="stage-result-title">
      <div className="panel__header">
        <div>
          <h2 id="stage-result-title" className="panel__title">Stage results</h2>
          <p className="panel__subtitle">Enter official race bib numbers. New results and corrections are saved and calculated together.</p>
        </div>
        <span className="score-chip">Stages 1–{FINAL_STAGE_NUMBER}</span>
      </div>

      {riders.length === 0 && <p className="message message--error">No current-edition riders are available for result entry.</p>}

      <div className="stage-result__toolbar">
        <label className="rider-filter">
          <span>Stage input</span>
          <select
            aria-label="Stage input"
            value={selectedStage}
            onChange={(event) => selectStage(Number(event.target.value))}
            disabled={isLoadingStages || isSubmitting}
          >
            {candidateStages.map((stageNumber) => (
              <option
                key={stageNumber}
                value={stageNumber}
                disabled={stageNumber === currentStage && isLatestStagePending && latestSavedStage !== currentStage}
              >
                Stage {stageNumber}{stageNumber === latestSavedStage ? " (latest saved)" : " (next)"}
              </option>
            ))}
          </select>
        </label>
        {isLoadingStages && <span className="muted" role="status">Loading saved stage input…</span>}
      </div>

      {!isLoadingStages && selectedResult !== null && (
        <div className={`message ${selectedResult.state === "PUBLISHED" ? "message--info" : "message--error"}`} role="status">
          {selectedResult.state === "PUBLISHED"
            ? `Stage ${selectedStage} is published. Saving a correction will recalculate and replace its outcome.`
            : `Stage ${selectedStage} input is saved and pending calculation. Retry without resaving, or submit a valid correction.`}
        </div>
      )}
      {isLatestStagePending && selectedStage === latestSavedStage && selectedStage !== currentStage && (
        <p className="message message--error" role="status">The next stage is locked until this saved input is successfully calculated and published.</p>
      )}
      {selectedResult?.state === "PENDING_CALCULATION" && hasUnsavedChanges && (
        <p className="message message--info" role="status">Retry uses the saved input shown when this stage was loaded, not these unsaved edits.</p>
      )}

      <fieldset className="stage-result__fieldset" disabled={isLoadingStages || isSubmitting || riders.length === 0}>
        <legend>Stage finishers</legend>
        <div className="stage-result__bib-grid">
          {Array.from({ length: STAGE_RESULT_FINISHER_COUNT }, (_, index) => (
            <StageBibSelect
              key={`finisher-${index + 1}`}
              label={`Place ${index + 1}`}
              value={form.finishers[index] ?? ""}
              riders={riders}
              onChange={(value) => updateFinisher(index, value)}
            />
          ))}
        </div>
      </fieldset>

      <fieldset className="stage-result__fieldset" disabled={isLoadingStages || isSubmitting || riders.length === 0}>
        <legend>Last five finishers</legend>
        <div className="stage-result__bib-grid">
          {Array.from({ length: STAGE_RESULT_LAST_FIVE_COUNT }, (_, index) => (
            <StageBibSelect
              key={`last-five-${index + 1}`}
              label={`Place ${FIRST_LAST_FIVE_PLACE + index}`}
              value={form.lastFive[index] ?? ""}
              riders={riders}
              onChange={(value) => updateLastFive(index, value)}
            />
          ))}
        </div>
      </fieldset>

      <fieldset className="stage-result__fieldset" disabled={isLoadingStages || isSubmitting || riders.length === 0}>
        <legend>Jersey classification leaders</legend>
        <div className="stage-result__bib-grid stage-result__bib-grid--jerseys">
          {JERSEY_LEADER_FIELDS.map(({ field, label }) => (
            <StageBibSelect
              key={field}
              label={label}
              value={form.jerseyLeaders[field]}
              riders={riders}
              onChange={(value) => updateJerseyLeader(field, value)}
            />
          ))}
        </div>
      </fieldset>

      <div className="stage-result__optional-grid">
        <StageBibSelect
          label="Most combative rider (optional)"
          value={form.mostCombativeRaceBibNumber}
          riders={riders}
          onChange={(value) => setForm((previous) => ({ ...previous, mostCombativeRaceBibNumber: value }))}
          disabled={isLoadingStages || isSubmitting || riders.length === 0}
        />
        <label className="rider-filter">
          <span>Withdrawals (optional, comma-separated race bibs)</span>
          <input
            type="text"
            inputMode="numeric"
            value={form.withdrawals}
            onChange={(event) => setForm((previous) => ({ ...previous, withdrawals: event.target.value }))}
            placeholder="e.g. 12, 45"
            disabled={isLoadingStages || isSubmitting || riders.length === 0}
          />
        </label>
      </div>

      <div className="stage-result__actions">
        <button
          type="button"
          className="toolbar__button"
          onClick={() => void saveAndCalculate()}
          disabled={isLoadingStages || isSubmitting || riders.length === 0 || (selectedStage === currentStage && isLatestStagePending && latestSavedStage !== currentStage)}
        >
          {isSubmitting ? "Processing…" : "Save and calculate"}
        </button>
        {selectedResult?.state === "PENDING_CALCULATION" && (
          <button
            type="button"
            className="toolbar__button toolbar__button--secondary"
            onClick={() => void retryCalculation(selectedResult)}
            disabled={isLoadingStages || isSubmitting}
          >
            Retry calculation
          </button>
        )}
      </div>

      {!isLoadingStages && !validation.error && <p className="muted">All required inputs identify current-edition riders.</p>}
      {feedback !== null && (
        <p className={`message ${feedback.kind === "error" ? "message--error" : "message--info"}`} role="status" aria-live="polite">
          {feedback.message}
        </p>
      )}
    </section>
  );
}




