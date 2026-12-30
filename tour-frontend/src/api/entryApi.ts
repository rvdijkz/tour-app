/** Requests for the signed-in player's own entry. */
import { requestJson } from "./httpClient";
import type { EntryData, MyEntry } from "./types";

export function getMyEntry(editionId: string, signal?: AbortSignal): Promise<MyEntry> {
  return requestJson(`/me/editions/${editionId}/entry`, { signal });
}

/** Saves an entry that may be incomplete. The accepted submission does not change (GR-26). */
export function saveDraft(editionId: string, entry: EntryData): Promise<MyEntry> {
  return requestJson(`/me/editions/${editionId}/entry/draft`, { method: "PUT", body: JSON.stringify(entry) });
}

/** Final submission; only accepted when the entry is complete and valid (GR-25). */
export function submitEntry(editionId: string, entry: EntryData): Promise<MyEntry> {
  return requestJson(`/me/editions/${editionId}/entry/submission`, { method: "POST", body: JSON.stringify(entry) });
}
