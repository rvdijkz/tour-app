import type { components } from "./openapi.generated";

/**
 * Public health payload returned by the backend API.
 */
export interface HealthResponse {
  status: string;
  timestamp: string;
}

export interface PlayerProfileResponse {
  playerId: number;
  username: string;
  displayName: string;
}

export interface UpdatePlayerProfileRequest {
  displayName: string;
}

/**
 * Public edition summary payload returned by the backend API.
 */
export type EditionSummary = components["schemas"]["EditionSummary"];
export type EditionListResponse = components["schemas"]["EditionListResponse"];
export type SubmittedEntryResponse = components["schemas"]["SubmittedEntryResponse"];
export type PublishedStageResult = components["schemas"]["PublishedStageResult"];
export type PublishedFinalResults = components["schemas"]["PublishedFinalResults"];
export type RiderImportResponse = components["schemas"]["RiderImportResponse"];

/**
 * Public rider summary payload returned by the backend API.
 */
export interface RiderSummary {
  riderId: number;
  gameRiderNumber: number;
  raceBibNumber: number;
  name: string;
  value: number;
  nationality: string;
  withdrawn: boolean;
}

/**
 * Public rider list payload returned by the backend API.
 */
export interface RiderListResponse {
  editionId: number;
  riders: RiderSummary[];
}

/**
 * Public standing row payload returned by the backend API.
 */
export interface StandingRow {
  rank: number;
  playerId: number;
  playerName: string;
  teamName: string;
  totalPoints: number;
}

/**
 * Public standings payload returned by the backend API.
 */
export interface StandingsResponse {
  editionId: number;
  stage: number;
  standings: StandingRow[];
}

export interface StageRiderReference {
  riderId: number;
  riderName: string;
  raceBibNumber: number;
}

export interface ScoreContribution {
  ruleCode: string;
  description: string;
  points: number;
}

export interface RiderStageScore {
  position: number;
  rider: StageRiderReference;
  substitute: boolean;
  points: number;
  scoreItems: ScoreContribution[];
}

export interface StageSubstitution {
  effectiveStage: number;
  position: number;
  replacedRider: StageRiderReference;
  substituteRider: StageRiderReference;
}

export interface StageHistoryItem {
  stage: number;
  stagePoints: number;
  totalPoints: number;
  substitutions: StageSubstitution[];
  riderScores: RiderStageScore[];
}

export interface PlayerStandingDetail {
  editionId: number;
  stage: number;
  player: StandingRow;
  stageHistory: StageHistoryItem[];
}

export interface CreateEditionRequest {
  year: number;
}

export type CreateEditionResponse = components["schemas"]["CreateEditionResponse"];

export interface UpdateDeadlineRequest {
  entryDeadline: string;
}

export interface DeadlineConfigurationResponse {
  editionId: number;
  entryDeadline: string;
  reopenAllowed: boolean;
}

export interface UpdateReserveBudgetRequest {
  reserveBudget: number;
}

export interface ReserveBudgetConfigurationResponse {
  editionId: number;
  reserveBudget: number;
  locked: boolean;
}

export interface UpdateRequiredNationalityRequest {
  requiredNationality: string;
}

export interface RequiredNationalityConfigurationResponse {
  editionId: number;
  requiredNationality: string;
  locked: boolean;
}

export interface UpdateDoublePointsStagesRequest {
  doublePointsStages: number[];
}

export interface DoublePointsStagesConfigurationResponse {
  editionId: number;
  doublePointsStages: number[];
  locked: boolean;
}

export type BibPlacement = components["schemas"]["BibPlacement"];
export type JerseyLeaders = components["schemas"]["JerseyLeaders"];
export type SaveStageResultRequest = components["schemas"]["SaveStageResultRequest"];
export type AdminStageResultResponse = components["schemas"]["AdminStageResultResponse"];
export type AdminStageResultState = AdminStageResultResponse["state"];
export type StageCalculationResponse = components["schemas"]["StageCalculationResponse"];

export type EntryStatus = "DRAFT" | "SUBMITTED";

export interface SaveEntryDraftRequest {
  displayName?: string;
  teamName: string;
  riderIds: number[];
  finisherCountPrediction: number | null;
}

export interface EntryResponse {
  editionId: number;
  playerId: number;
  status: EntryStatus;
  teamName: string;
  riderIds: number[];
  finisherCountPrediction: number | null;
  submittedAt?: string | null;
}

export type ClassificationType = "GENERAL" | "POINTS" | "MOUNTAINS";

export interface ClassificationPrediction {
  classification: ClassificationType;
  riderIds: number[];
}

export interface SavePredictionsRequest {
  predictions: ClassificationPrediction[];
}

export interface PredictionsResponse {
  editionId: number;
  playerId: number;
  predictions: ClassificationPrediction[];
}

