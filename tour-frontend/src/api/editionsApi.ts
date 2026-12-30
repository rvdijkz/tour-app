/**
 * Public, read-only requests. Components call these functions and never build URLs themselves.
 *
 * Every function accepts an AbortSignal, so that a request can be cancelled when the user
 * leaves the page before the answer has arrived.
 */
import { nullWhenNotFound, requestJson } from "./httpClient";
import type {
  Edition,
  FinalResults,
  Participant,
  PlayerDetail,
  PublishedStageResult,
  Rider,
  Standings
} from "./types";

export function listEditions(signal?: AbortSignal): Promise<Edition[]> {
  return requestJson("/editions", { signal });
}

export function getEdition(editionId: string, signal?: AbortSignal): Promise<Edition> {
  return requestJson(`/editions/${editionId}`, { signal });
}

export function listRiders(editionId: string, signal?: AbortSignal): Promise<Rider[]> {
  return requestJson(`/editions/${editionId}/riders`, { signal });
}

export function listParticipants(editionId: string, signal?: AbortSignal): Promise<Participant[]> {
  return requestJson(`/editions/${editionId}/participants`, { signal });
}

export function getStandings(editionId: string, signal?: AbortSignal): Promise<Standings> {
  return requestJson(`/editions/${editionId}/standings`, { signal });
}

/** Returns null when the player is unknown or entries are not public yet. */
export function getPlayerDetail(
  editionId: string,
  playerId: string,
  signal?: AbortSignal
): Promise<PlayerDetail | null> {
  return nullWhenNotFound(
    requestJson<PlayerDetail>(`/editions/${editionId}/players/${encodeURIComponent(playerId)}`, { signal })
  );
}

export function listStageResults(editionId: string, signal?: AbortSignal): Promise<PublishedStageResult[]> {
  return requestJson(`/editions/${editionId}/stages`, { signal });
}

/** Returns null while no final results have been published. */
export async function getFinalResults(editionId: string, signal?: AbortSignal): Promise<FinalResults | null> {
  const published = await nullWhenNotFound(
    requestJson<{ result: FinalResults }>(`/editions/${editionId}/final-results`, { signal })
  );
  return published?.result ?? null;
}
