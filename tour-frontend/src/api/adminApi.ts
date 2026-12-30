/** Requests that only an administrator may make. The backend checks the role on every one. */
import { nullWhenNotFound, requestJson } from "./httpClient";
import type {
  Edition,
  FinalResults,
  SavedFinalResults,
  SavedStageInput,
  SettingsChange,
  StageInput,
  StageStatus
} from "./types";

export function createEdition(year: number): Promise<Edition> {
  return requestJson("/admin/editions", { method: "POST", body: JSON.stringify({ year }) });
}

/** Settings that are left out stay unchanged. */
export function updateSettings(editionId: string, change: SettingsChange): Promise<Edition> {
  return requestJson(`/admin/editions/${editionId}/settings`, { method: "PATCH", body: JSON.stringify(change) });
}

export function importRiders(editionId: string, file: File): Promise<{ importedCount: number }> {
  // FormData sends the file itself; the browser sets the matching Content-Type header.
  const body = new FormData();
  body.append("file", file);
  return requestJson(`/admin/editions/${editionId}/rider-import`, { method: "POST", body });
}

export function listStageStatuses(editionId: string, signal?: AbortSignal): Promise<StageStatus[]> {
  return requestJson(`/admin/editions/${editionId}/stages`, { signal });
}

/** Returns null when nothing has been saved for this stage. */
export function getStageInput(
  editionId: string,
  stage: number,
  signal?: AbortSignal
): Promise<SavedStageInput | null> {
  return nullWhenNotFound(requestJson<SavedStageInput>(`/admin/editions/${editionId}/stages/${stage}`, { signal }));
}

/** Succeeds once the input is saved, even if the calculation fails: check `status`. */
export function saveStage(editionId: string, stage: number, input: StageInput): Promise<StageStatus> {
  return requestJson(`/admin/editions/${editionId}/stages/${stage}`, { method: "PUT", body: JSON.stringify(input) });
}

export function retryStage(editionId: string, stage: number): Promise<StageStatus> {
  return requestJson(`/admin/editions/${editionId}/stages/${stage}/calculation`, { method: "POST" });
}

/** Returns null when no final results have been saved. */
export function getFinalInput(editionId: string, signal?: AbortSignal): Promise<SavedFinalResults | null> {
  return nullWhenNotFound(requestJson<SavedFinalResults>(`/admin/editions/${editionId}/final-results`, { signal }));
}

export function saveFinalResults(editionId: string, input: FinalResults): Promise<SavedFinalResults> {
  return requestJson(`/admin/editions/${editionId}/final-results`, { method: "PUT", body: JSON.stringify(input) });
}
