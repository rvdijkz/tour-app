import type {
  CreateEditionRequest,
  CreateEditionResponse,
  AdminStageResultResponse,
  DeadlineConfigurationResponse,
  DoublePointsStagesConfigurationResponse,
  EntryResponse,
  EditionSummary,
  HealthResponse,
  PlayerProfileResponse,
  UpdatePlayerProfileRequest,
  PlayerStandingDetail,
  PredictionsResponse,
  RequiredNationalityConfigurationResponse,
  ReserveBudgetConfigurationResponse,
  RiderListResponse,
  SavePredictionsRequest,
  SaveEntryDraftRequest,
  SaveStageResultRequest,
  StageCalculationResponse,
  StandingsResponse,
  UpdateDeadlineRequest,
  UpdateDoublePointsStagesRequest,
  UpdateRequiredNationalityRequest,
  UpdateReserveBudgetRequest
} from "./types";
import type { HttpClient } from "./httpClient";

/**
 * Dedicated frontend service aligned with the backend OpenAPI contract.
 */
export class TourApiClient {
  private readonly httpClient: HttpClient;

  constructor(httpClient: HttpClient) {
    this.httpClient = httpClient;
  }

  getHealth(): Promise<HealthResponse> {
    return this.httpClient.request<HealthResponse>("/health");
  }

  getCurrentEdition(): Promise<EditionSummary> {
    return this.httpClient.request<EditionSummary>("/editions/current");
  }

  listRiders(editionId: number): Promise<RiderListResponse> {
    return this.httpClient.request<RiderListResponse>(`/editions/${editionId}/riders`);
  }

  getStandings(editionId: number): Promise<StandingsResponse> {
    return this.httpClient.request<StandingsResponse>(`/editions/${editionId}/standings`);
  }

  getPlayerStandingDetail(editionId: number, playerId: number): Promise<PlayerStandingDetail> {
    return this.httpClient.request<PlayerStandingDetail>(`/editions/${editionId}/standings/${playerId}`);
  }

  getCurrentEntry(editionId: number): Promise<EntryResponse> {
    return this.httpClient.request<EntryResponse>(`/editions/${editionId}/entries/current`);
  }

  getCurrentPlayerProfile(): Promise<PlayerProfileResponse> {
    return this.httpClient.request<PlayerProfileResponse>("/players/current/profile");
  }

  updateCurrentPlayerProfile(request: UpdatePlayerProfileRequest): Promise<PlayerProfileResponse> {
    return this.httpClient.request<PlayerProfileResponse>("/players/current/profile", {
      method: "PATCH",
      body: request
    });
  }

  saveEntryDraft(editionId: number, request: SaveEntryDraftRequest): Promise<EntryResponse> {
    return this.httpClient.request<EntryResponse>(`/editions/${editionId}/entries/draft`, {
      method: "PUT",
      body: request
    });
  }

  submitEntry(editionId: number): Promise<EntryResponse> {
    return this.httpClient.request<EntryResponse>(`/editions/${editionId}/entries/submit`, {
      method: "POST"
    });
  }

  getCurrentPredictions(editionId: number): Promise<PredictionsResponse> {
    return this.httpClient.request<PredictionsResponse>(`/editions/${editionId}/predictions/current`);
  }

  savePredictions(editionId: number, request: SavePredictionsRequest): Promise<PredictionsResponse> {
    return this.httpClient.request<PredictionsResponse>(`/editions/${editionId}/predictions`, {
      method: "PUT",
      body: request
    });
  }

  createEdition(request: CreateEditionRequest): Promise<CreateEditionResponse> {
    return this.httpClient.request<CreateEditionResponse>("/admin/editions", {
      method: "POST",
      body: request
    });
  }

  updateEditionDeadline(editionId: number, request: UpdateDeadlineRequest): Promise<DeadlineConfigurationResponse> {
    return this.httpClient.request<DeadlineConfigurationResponse>(`/admin/editions/${editionId}/deadline`, {
      method: "PATCH",
      body: request
    });
  }

  updateReserveBudget(
    editionId: number,
    request: UpdateReserveBudgetRequest
  ): Promise<ReserveBudgetConfigurationResponse> {
    return this.httpClient.request<ReserveBudgetConfigurationResponse>(`/admin/editions/${editionId}/reserve-budget`, {
      method: "PATCH",
      body: request
    });
  }

  updateRequiredNationality(
    editionId: number,
    request: UpdateRequiredNationalityRequest
  ): Promise<RequiredNationalityConfigurationResponse> {
    return this.httpClient.request<RequiredNationalityConfigurationResponse>(`/admin/editions/${editionId}/required-nationality`, {
      method: "PATCH",
      body: request
    });
  }

  updateDoublePointsStages(
    editionId: number,
    request: UpdateDoublePointsStagesRequest
  ): Promise<DoublePointsStagesConfigurationResponse> {
    return this.httpClient.request<DoublePointsStagesConfigurationResponse>(`/admin/editions/${editionId}/double-points-stages`, {
      method: "PATCH",
      body: request
    });
  }

  getAdminStageResult(editionId: number, stageNumber: number): Promise<AdminStageResultResponse> {
    return this.httpClient.request<AdminStageResultResponse>(
      `/admin/editions/${editionId}/stages/${stageNumber}/results`
    );
  }

  saveStageResult(
    editionId: number,
    stageNumber: number,
    request: SaveStageResultRequest
  ): Promise<AdminStageResultResponse> {
    return this.httpClient.request<AdminStageResultResponse>(
      `/admin/editions/${editionId}/stages/${stageNumber}/results`,
      { method: "PUT", body: request }
    );
  }

  correctStageResult(
    editionId: number,
    stageNumber: number,
    request: SaveStageResultRequest
  ): Promise<AdminStageResultResponse> {
    return this.httpClient.request<AdminStageResultResponse>(
      `/admin/editions/${editionId}/stages/${stageNumber}/results`,
      { method: "PATCH", body: request }
    );
  }

  calculateStage(editionId: number, stageNumber: number): Promise<StageCalculationResponse> {
    return this.httpClient.request<StageCalculationResponse>(
      `/admin/editions/${editionId}/stages/${stageNumber}/calculate`,
      { method: "POST" }
    );
  }
}

