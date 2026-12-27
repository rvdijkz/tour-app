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
export interface EditionSummary {
  editionId: number;
  year: number;
  entryDeadline: string;
  reserveBudget: number;
  requiredNationality: string;
  currentStage: number;
  doublePointsStages: number[];
}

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

export interface ClearedDataSummary {
  teams: boolean;
  predictions: boolean;
  stageResults: boolean;
  standings: boolean;
}

export interface CreateEditionRequest {
  year: number;
}

export interface CreateEditionResponse {
  editionId: number;
  year: number;
  createdAt: string;
  cleared: ClearedDataSummary;
}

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

