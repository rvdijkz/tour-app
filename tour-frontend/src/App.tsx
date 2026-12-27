import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { environment } from "./config/env";
import { FetchHttpClient } from "./api/httpClient";
import { TokenProvider } from "./api/tokenProvider";
import { TourApiClient } from "./api/tourApiClient";
import type {
  ClassificationType,
  EditionSummary,
  SubmittedEntryResponse,
  PublishedStageResult,
  PublishedFinalResults,
  EntryResponse,
  PredictionsResponse,
  PlayerStandingDetail,
  PlayerProfileResponse,
  RiderSummary,
  SavePredictionsRequest,
  StandingRow
} from "./api/types";
import {
  ALL_STAGES_FILTER,
  filterStageHistory,
  formatScoreContribution,
  getStageHistoryFilterOptions,
  getHiddenScoreContributionCount,
  getVisibleScoreContributions,
  type StageHistoryFilter
} from "./ui/detailPresentation";
import {
  ALL_TEAMS_FILTER,
  filterStandings,
  getTeamOptions,
  sortStandings,
  STANDINGS_SORT_POINTS_DESC,
  STANDINGS_SORT_RANK,
  type StandingsSort
} from "./ui/standingsPresentation";
import {
  ALL_RIDER_PREVIEW_STAGES,
  buildRiderStageScorePreview,
  filterRiderPreviewByStage,
  getRiderPreviewStageOptions,
  type RiderPreviewStageFilter
} from "./ui/riderDetailPresentation";
import {
  loadDashboardState,
  saveDashboardState
} from "./ui/dashboardStatePersistence";
import { buildDashboardUrlSearch, loadDashboardUrlState } from "./ui/dashboardUrlState";
import StageResultAdmin from "./ui/StageResultAdmin";
import {
  filterRiders,
  formatRiderValue,
  getNationalityOptions,
  RIDER_SORT_NAME,
  RIDER_SORT_VALUE_DESC,
  sortRiders,
  type RiderSort
} from "./ui/riderPresentation";

type AppView = "standings" | "riders" | "entry" | "admin";
type AdminAction = "createEdition" | "riderImport" | "entryDeadline" | "reserveBudget" | "requiredNationality" | "doublePointsStages";
type AdminSectionKey =
  | "context"
  | "createEdition"
  | "entryDeadline"
  | "reserveBudget"
  | "requiredNationality"
  | "doublePointsStages";
type AdminFeedback = {
  action: AdminAction;
  message: string;
  kind: "info" | "error";
};

type EntryFeedback = {
  message: string;
  kind: "info" | "error";
};

type PredictionSlots = Record<ClassificationType, (number | null)[]>;
type PredictionTarget = { classification: ClassificationType; position: number };

const VIEW_STANDINGS: AppView = "standings";
const VIEW_RIDERS: AppView = "riders";
const VIEW_ENTRY: AppView = "entry";
const VIEW_ADMIN: AppView = "admin";
const ALL_NATIONALITIES = "ALL";
const RIDER_PREVIEW_PLAYER_LIMIT = 8;
const MAIN_TEAM_LAST_POSITION = 11;
const RESERVE_START_POSITION = MAIN_TEAM_LAST_POSITION + 1;
const KLUNS_POSITION = 14;
const ENTRY_TEAM_SIZE = KLUNS_POSITION;
const MAIN_TEAM_BUDGET = 100;
const REQUIRED_NATIONALITY_POSITION = MAIN_TEAM_LAST_POSITION;
const PREDICTION_CANDIDATE_LIMIT = 10;
const TOP_PREDICTION_COUNT = 5;
const DISPLAY_NAME_MAX_LENGTH = 120;
const CLASSIFICATION_GENERAL: ClassificationType = "GENERAL";
const CLASSIFICATION_POINTS: ClassificationType = "POINTS";
const CLASSIFICATION_MOUNTAINS: ClassificationType = "MOUNTAINS";
const PREDICTION_CLASSIFICATIONS: { type: ClassificationType; label: string }[] = [
  { type: CLASSIFICATION_GENERAL, label: "General" },
  { type: CLASSIFICATION_POINTS, label: "Points" },
  { type: CLASSIFICATION_MOUNTAINS, label: "Mountains" }
];

function formatEditionLabel(year: number, stage: number): string {
  return `Edition ${year} - Stage ${stage}`;
}

function toDateTimeLocalValue(isoDateTime: string | null): string {
  if (isoDateTime === null) return "";
  const parsed = new Date(isoDateTime);
  if (Number.isNaN(parsed.getTime())) {
    return "";
  }

  const timezoneOffsetMs = parsed.getTimezoneOffset() * 60 * 1000;
  const localDate = new Date(parsed.getTime() - timezoneOffsetMs);
  return localDate.toISOString().slice(0, 16);
}

function formatDateTimeForDisplay(isoDateTime: string | null): string {
  if (isoDateTime === null) return "Not set";
  const parsed = new Date(isoDateTime);
  if (Number.isNaN(parsed.getTime())) {
    return isoDateTime;
  }

  return parsed.toLocaleString();
}

function normalizeStageList(value: string): string {
  const parsedStages = Array.from(
    new Set(
      value
        .split(",")
        .map((part) => Number(part.trim()))
        .filter((stage) => Number.isInteger(stage))
    )
  ).sort((left, right) => left - right);

  return parsedStages.join(",");
}

function isNotFoundError(error: unknown): boolean {
  return error instanceof Error && error.message.includes("404");
}

function toPredictionSlots(riderIds: number[]): (number | null)[] {
  return Array.from({ length: TOP_PREDICTION_COUNT }, (_, index) => riderIds[index] ?? null);
}

function predictionIdsForSave(slots: (number | null)[]): number[] | null {
  let lastSelected = slots.length - 1;
  while (lastSelected >= 0 && slots[lastSelected] === null) lastSelected--;
  const filled = slots.slice(0, lastSelected + 1);
  return filled.some((id) => id === null) ? null : filled.filter((id): id is number => id !== null);
}

function predictionsMatchRequest(saved: PredictionsResponse, request: SavePredictionsRequest): boolean {
  return request.predictions.every((expected) => {
    const persisted = saved.predictions.find((prediction) => prediction.classification === expected.classification);
    return persisted !== undefined && JSON.stringify(persisted.riderIds) === JSON.stringify(expected.riderIds);
  });
}

/**
 * Minimal app shell proving API layer usage stays outside UI components.
 */
export default function App() {
  const [activeView, setActiveView] = useState<AppView>(VIEW_STANDINGS);
  const [editionLabel, setEditionLabel] = useState<string>("No edition loaded");
  const [activeEditionId, setActiveEditionId] = useState<number | null>(null);
  const [editions, setEditions] = useState<EditionSummary[]>([]);
  const [browsedEditionId, setBrowsedEditionId] = useState<number | null>(null);
  const [publicSubmission, setPublicSubmission] = useState<SubmittedEntryResponse | null>(null);
  const [publicSubmissionMessage, setPublicSubmissionMessage] = useState<string>("");
  const [publishedStage, setPublishedStage] = useState<PublishedStageResult | null>(null);
  const [publishedFinal, setPublishedFinal] = useState<PublishedFinalResults | null>(null);
  const [publishedStageNumber, setPublishedStageNumber] = useState<string>("1");
  const [publishedResultsMessage, setPublishedResultsMessage] = useState<string>("");
  const [isLoadingPublishedResults, setIsLoadingPublishedResults] = useState<boolean>(false);
  const [standings, setStandings] = useState<StandingRow[]>([]);
  const [riders, setRiders] = useState<RiderSummary[]>([]);
  const [selectedPlayerDetail, setSelectedPlayerDetail] = useState<PlayerStandingDetail | null>(null);
  const [riderSearchQuery, setRiderSearchQuery] = useState<string>("");
  const [riderNationalityFilter, setRiderNationalityFilter] = useState<string>(ALL_NATIONALITIES);
  const [includeWithdrawnRiders, setIncludeWithdrawnRiders] = useState<boolean>(true);
  const [standingsPlayerQuery, setStandingsPlayerQuery] = useState<string>("");
  const [standingsTeamFilter, setStandingsTeamFilter] = useState<string>(ALL_TEAMS_FILTER);
  const [standingsSort, setStandingsSort] = useState<StandingsSort>(STANDINGS_SORT_RANK);
  const [errorMessage, setErrorMessage] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isLoadingDetail, setIsLoadingDetail] = useState<boolean>(false);
  const [detailStageFilter, setDetailStageFilter] = useState<StageHistoryFilter>(ALL_STAGES_FILTER);
  const [selectedRider, setSelectedRider] = useState<RiderSummary | null>(null);
  const [selectedRiderScorePreview, setSelectedRiderScorePreview] = useState<ReturnType<typeof buildRiderStageScorePreview>>(
    []
  );
  const [isLoadingRiderPreview, setIsLoadingRiderPreview] = useState<boolean>(false);
  const [riderPreviewErrorMessage, setRiderPreviewErrorMessage] = useState<string>("");
  const [riderPreviewStageFilter, setRiderPreviewStageFilter] = useState<RiderPreviewStageFilter>(ALL_RIDER_PREVIEW_STAGES);
  const [riderSort, setRiderSort] = useState<RiderSort>(RIDER_SORT_NAME);
  const [isDashboardStateHydrated, setIsDashboardStateHydrated] = useState<boolean>(false);
  const [adminEditionYear, setAdminEditionYear] = useState<string>("2027");
  const [adminEntryDeadline, setAdminEntryDeadline] = useState<string>("");
  const [adminReserveBudget, setAdminReserveBudget] = useState<string>("20");
  const [adminRequiredNationality, setAdminRequiredNationality] = useState<string>("NLD");
  const [adminDoublePointsStages, setAdminDoublePointsStages] = useState<string>("5,12");
  const [adminFeedback, setAdminFeedback] = useState<AdminFeedback | null>(null);
  const [isLoadingAdmin, setIsLoadingAdmin] = useState<boolean>(false);
  const [activeAdminAction, setActiveAdminAction] = useState<AdminAction | null>(null);
  const [adminContext, setAdminContext] = useState<EditionSummary | null>(null);
  const [adminRiderFile, setAdminRiderFile] = useState<File | null>(null);
  const [playerEntry, setPlayerEntry] = useState<EntryResponse | null>(null);
  const [entryTeamName, setEntryTeamName] = useState<string>("");
  const [playerProfile, setPlayerProfile] = useState<PlayerProfileResponse | null>(null);
  const [playerDisplayName, setPlayerDisplayName] = useState<string>("");
  const [isLoadingProfile, setIsLoadingProfile] = useState<boolean>(false);
  const [profileFeedback, setProfileFeedback] = useState<EntryFeedback | null>(null);
  const [entrySelectedRiderIds, setEntrySelectedRiderIds] = useState<(number | null)[]>(
    () => Array(ENTRY_TEAM_SIZE).fill(null)
  );
  const [entryTargetPosition, setEntryTargetPosition] = useState<number>(0);
  const [entryRiderSearchQuery, setEntryRiderSearchQuery] = useState<string>("");
  const [isAvailableRidersOpen, setIsAvailableRidersOpen] = useState<boolean>(false);
  const availableRidersDialogRef = useRef<HTMLDivElement>(null);
  const availableRidersTriggerRef = useRef<HTMLButtonElement>(null);
  const [entryFinisherCountPrediction, setEntryFinisherCountPrediction] = useState<string>("");
  const [predictionSlots, setPredictionSlots] = useState<PredictionSlots>(() => ({
    GENERAL: toPredictionSlots([]), POINTS: toPredictionSlots([]), MOUNTAINS: toPredictionSlots([])
  }));
  const [predictionTarget, setPredictionTarget] = useState<PredictionTarget>({ classification: CLASSIFICATION_GENERAL, position: 0 });
  const [predictionRiderSearchQuery, setPredictionRiderSearchQuery] = useState<string>("");
  const [isPredictionRidersOpen, setIsPredictionRidersOpen] = useState<boolean>(false);
  const predictionRidersDialogRef = useRef<HTMLDivElement>(null);
  const predictionRidersTriggerRef = useRef<HTMLButtonElement>(null);
  const [entryFeedback, setEntryFeedback] = useState<EntryFeedback | null>(null);
  const [isLoadingEntry, setIsLoadingEntry] = useState<boolean>(false);
  const [isSavingEntry, setIsSavingEntry] = useState<boolean>(false);
  const [isSavingPredictions, setIsSavingPredictions] = useState<boolean>(false);
  const [hasSavedPredictions, setHasSavedPredictions] = useState<boolean>(false);
  const [hasUnsavedPredictionChanges, setHasUnsavedPredictionChanges] = useState<boolean>(false);

  const apiClient = useMemo(() => {
    const tokenProvider = new TokenProvider(() => null);
    const httpClient = new FetchHttpClient({
      baseUrl: environment.apiBaseUrl,
      tokenProvider
    });

    return new TourApiClient(httpClient);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void apiClient.listEditions().then((response) => {
      if (!cancelled) setEditions(response.editions);
    }).catch(() => {
      if (!cancelled) setEditions([]);
    });
    return () => { cancelled = true; };
  }, [apiClient]);

  useEffect(() => {
    if (!isAvailableRidersOpen) return;

    const dialog = availableRidersDialogRef.current;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusableSelector = "button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex='-1'])";
    dialog?.querySelector<HTMLInputElement>("input[type='search']")?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsAvailableRidersOpen(false);
        return;
      }
      if (event.key !== "Tab" || dialog === null) return;

      const focusableElements = Array.from(dialog.querySelectorAll<HTMLElement>(focusableSelector));
      if (focusableElements.length === 0) return;
      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];
      if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousBodyOverflow;
      previouslyFocused?.focus();
      availableRidersTriggerRef.current?.focus();
    };
  }, [isAvailableRidersOpen]);

  useEffect(() => {
    if (!isPredictionRidersOpen) return;

    const dialog = predictionRidersDialogRef.current;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusableSelector = "button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex='-1'])";
    dialog?.querySelector<HTMLInputElement>("input[type='search']")?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsPredictionRidersOpen(false);
        return;
      }
      if (event.key !== "Tab" || dialog === null) return;

      const focusableElements = Array.from(dialog.querySelectorAll<HTMLElement>(focusableSelector));
      if (focusableElements.length === 0) return;
      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];
      if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousBodyOverflow;
      previouslyFocused?.focus();
      predictionRidersTriggerRef.current?.focus();
    };
  }, [isPredictionRidersOpen]);

  const nationalityOptions = useMemo(() => getNationalityOptions(riders), [riders]);
  const standingsTeamOptions = useMemo(() => getTeamOptions(standings), [standings]);

  const filteredRiders = useMemo(
    () =>
      filterRiders(riders, {
        searchQuery: riderSearchQuery,
        nationality: riderNationalityFilter,
        includeWithdrawn: includeWithdrawnRiders
      }),
    [includeWithdrawnRiders, riderNationalityFilter, riderSearchQuery, riders]
  );

  const sortedRiders = useMemo(() => sortRiders(filteredRiders, riderSort), [filteredRiders, riderSort]);

  const filteredStandings = useMemo(
    () =>
      filterStandings(standings, {
        playerQuery: standingsPlayerQuery,
        teamName: standingsTeamFilter
      }),
    [standings, standingsPlayerQuery, standingsTeamFilter]
  );

  const sortedStandings = useMemo(
    () => sortStandings(filteredStandings, standingsSort),
    [filteredStandings, standingsSort]
  );

  const detailStageFilterOptions = useMemo(
    () => getStageHistoryFilterOptions(selectedPlayerDetail?.stageHistory ?? []),
    [selectedPlayerDetail]
  );

  const filteredStageHistory = useMemo(
    () => filterStageHistory(selectedPlayerDetail?.stageHistory ?? [], detailStageFilter),
    [detailStageFilter, selectedPlayerDetail]
  );

  const riderPreviewStageOptions = useMemo(
    () => getRiderPreviewStageOptions(selectedRiderScorePreview),
    [selectedRiderScorePreview]
  );

  const filteredRiderPreviewRows = useMemo(
    () => filterRiderPreviewByStage(selectedRiderScorePreview, riderPreviewStageFilter),
    [riderPreviewStageFilter, selectedRiderScorePreview]
  );

  const riderById = useMemo(() => {
    return new Map<number, RiderSummary>(riders.map((rider) => [rider.riderId, rider]));
  }, [riders]);

  const selectedEntryRiders = useMemo(() => {
    return entrySelectedRiderIds.map((riderId) => riderId === null ? null : riderById.get(riderId) ?? null);
  }, [entrySelectedRiderIds, riderById]);

  const selectedEntryRiderCount = entrySelectedRiderIds.filter((riderId) => riderId !== null).length;
  const availableEntryRiders = useMemo(() => {
    const query = entryRiderSearchQuery.trim().toLowerCase();
    return sortRiders(riders, RIDER_SORT_VALUE_DESC).filter((rider) =>
      rider.name.toLowerCase().includes(query) ||
      rider.nationality.toLowerCase().includes(query) ||
      String(rider.gameRiderNumber).includes(query) ||
      String(rider.raceBibNumber).includes(query)
    );
  }, [entryRiderSearchQuery, riders]);

  const selectedMainTeamValue = useMemo(() => {
    return selectedEntryRiders
      .slice(0, MAIN_TEAM_LAST_POSITION)
      .reduce((total, rider) => total + (rider?.value ?? 0), 0);
  }, [selectedEntryRiders]);

  const selectedReserveValue = useMemo(() => {
    return selectedEntryRiders
      .slice(RESERVE_START_POSITION - 1, KLUNS_POSITION - 1)
      .reduce((total, rider) => total + (rider?.value ?? 0), 0);
  }, [selectedEntryRiders]);

  const requiredNationalityRider = selectedEntryRiders[REQUIRED_NATIONALITY_POSITION - 1];
  const hasRequiredNationalityAtPosition =
    adminContext !== null && requiredNationalityRider !== null && requiredNationalityRider?.nationality === adminContext.requiredNationality;
  const hasUnsavedTeamChanges = playerEntry !== null && (
    entryTeamName.trim() !== playerEntry.teamName ||
    entrySelectedRiderIds.some((id, index) => id !== (playerEntry.riderIds[index] ?? null)) ||
    entryFinisherCountPrediction.trim() !== (playerEntry.finisherCountPrediction == null ? "" : String(playerEntry.finisherCountPrediction))
  );
  const hasUnsavedNameChanges = playerProfile !== null && playerDisplayName.trim() !== playerProfile.displayName;
  const canSubmitEntry = playerEntry !== null && playerEntry.status === "DRAFT" && hasSavedPredictions &&
    playerProfile !== null && !isLoadingProfile && !hasUnsavedNameChanges && !hasUnsavedTeamChanges && !hasUnsavedPredictionChanges;

  useEffect(() => {
    if (!isAvailableRidersOpen) return;
    availableRidersDialogRef.current?.querySelector<HTMLInputElement>("input[type='search']")?.focus();
  }, [entrySelectedRiderIds, isAvailableRidersOpen]);

  useEffect(() => {
    if (!isPredictionRidersOpen) return;
    predictionRidersDialogRef.current?.querySelector<HTMLInputElement>("input[type='search']")?.focus();
  }, [isPredictionRidersOpen, predictionSlots]);
  const predictionCandidateRiders = useMemo(() => {
    const normalizedQuery = predictionRiderSearchQuery.trim().toLowerCase();
    const sorted = sortRiders(riders, RIDER_SORT_VALUE_DESC);
    if (normalizedQuery === "") {
      return sorted.slice(0, PREDICTION_CANDIDATE_LIMIT);
    }

    return sorted
      .filter((rider) => {
        const normalizedName = rider.name.toLowerCase();
        return (
          normalizedName.includes(normalizedQuery) ||
          rider.nationality.toLowerCase().includes(normalizedQuery) ||
          String(rider.riderId).includes(normalizedQuery) ||
          String(rider.gameRiderNumber).includes(normalizedQuery) ||
          String(rider.raceBibNumber).includes(normalizedQuery)
        );
      })
      .slice(0, PREDICTION_CANDIDATE_LIMIT);
  }, [predictionRiderSearchQuery, riders]);
  const hasActiveStandingsFilters =
    standingsPlayerQuery.trim() !== "" ||
    standingsTeamFilter !== ALL_TEAMS_FILTER ||
    standingsSort !== STANDINGS_SORT_RANK;
  const hasActiveRiderFilters =
    riderSearchQuery.trim() !== "" ||
    riderNationalityFilter !== ALL_NATIONALITIES ||
    !includeWithdrawnRiders ||
    riderSort !== RIDER_SORT_NAME;
  const hasActiveRiderPreviewStageFilter = riderPreviewStageFilter !== ALL_RIDER_PREVIEW_STAGES;
  const hasActiveDetailStageFilter = detailStageFilter !== ALL_STAGES_FILTER;
  const hasAnyActiveDashboardFilters =
    hasActiveStandingsFilters ||
    hasActiveRiderFilters ||
    hasActiveRiderPreviewStageFilter ||
    hasActiveDetailStageFilter;

  const adminContextEntryDeadline = adminContext !== null ? toDateTimeLocalValue(adminContext.entryDeadline) : "";
  const adminContextReserveBudget = adminContext !== null ? String(adminContext.reserveBudget) : "";
  const adminContextRequiredNationality = adminContext !== null ? adminContext.requiredNationality : "";
  const adminContextDoublePointsStages = adminContext !== null ? adminContext.doublePointsStages.join(",") : "";

  const isEntryDeadlineDirty = adminContext !== null && adminEntryDeadline !== adminContextEntryDeadline;
  const isReserveBudgetDirty = adminContext !== null && adminReserveBudget !== adminContextReserveBudget;
  const isRequiredNationalityDirty =
    adminContext !== null && adminRequiredNationality.trim().toUpperCase() !== adminContextRequiredNationality;
  const isDoublePointsStagesDirty =
    adminContext !== null && normalizeStageList(adminDoublePointsStages) !== normalizeStageList(adminContextDoublePointsStages);
  const canSaveEntryDeadline = adminContext === null || isEntryDeadlineDirty;
  const canSaveReserveBudget = adminContext === null || isReserveBudgetDirty;
  const canSaveRequiredNationality = adminContext === null || isRequiredNationalityDirty;
  const canSaveDoublePointsStages = adminContext === null || isDoublePointsStagesDirty;

  const getSaveHint = (canSave: boolean): string => {
    if (adminContext === null || isLoadingAdmin || canSave) {
      return "";
    }

    return "No changes to save.";
  };

  const getAdminHintId = (action: AdminAction): string => `admin-hint-${action}`;

  const getAdminFeedbackId = (action: AdminAction): string => `admin-feedback-${action}`;

  const getAdminSectionHeadingId = (section: AdminSectionKey): string => `admin-section-${section}`;

  const getAdminFeedbackDescribedBy = (action: AdminAction): string | undefined => {
    if (adminFeedback === null || adminFeedback.action !== action) {
      return undefined;
    }

    return getAdminFeedbackId(action);
  };

  const getAdminSaveDescribedBy = (action: AdminAction, canSave: boolean): string | undefined => {
    const describedByIds: string[] = [];
    if (getSaveHint(canSave) !== "") {
      describedByIds.push(getAdminHintId(action));
    }

    if (adminFeedback !== null && adminFeedback.action === action) {
      describedByIds.push(getAdminFeedbackId(action));
    }

    return describedByIds.length > 0 ? describedByIds.join(" ") : undefined;
  };

  const resetStandingsFilters = () => {
    setStandingsPlayerQuery("");
    setStandingsTeamFilter(ALL_TEAMS_FILTER);
    setStandingsSort(STANDINGS_SORT_RANK);
  };

  const resetRiderFilters = () => {
    setRiderSearchQuery("");
    setRiderNationalityFilter(ALL_NATIONALITIES);
    setIncludeWithdrawnRiders(true);
    setRiderSort(RIDER_SORT_NAME);
  };

  const resetDashboardFilters = () => {
    resetStandingsFilters();
    resetRiderFilters();
    setDetailStageFilter(ALL_STAGES_FILTER);
    setRiderPreviewStageFilter(ALL_RIDER_PREVIEW_STAGES);
  };

  useEffect(() => {
    if (adminFeedback === null || adminFeedback.kind !== "info") {
      return;
    }

    const { action, message } = adminFeedback;
    const timeoutId = window.setTimeout(() => {
      setAdminFeedback((previous) =>
        previous !== null && previous.kind === "info" && previous.action === action && previous.message === message
          ? null
          : previous
      );
    }, 3000);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [adminFeedback]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const savedState = loadDashboardState(window.localStorage) ?? undefined;
    const urlState = loadDashboardUrlState(window.location.search) ?? undefined;
    const mergedState = {
      ...savedState,
      ...urlState
    };

    if (mergedState.activeView !== undefined) {
      setActiveView(mergedState.activeView);
    }
    if (mergedState.standingsPlayerQuery !== undefined) {
      setStandingsPlayerQuery(mergedState.standingsPlayerQuery);
    }
    if (mergedState.standingsTeamFilter !== undefined) {
      setStandingsTeamFilter(mergedState.standingsTeamFilter);
    }
    if (mergedState.standingsSort !== undefined) {
      setStandingsSort(mergedState.standingsSort);
    }
    if (mergedState.riderSearchQuery !== undefined) {
      setRiderSearchQuery(mergedState.riderSearchQuery);
    }
    if (mergedState.riderNationalityFilter !== undefined) {
      setRiderNationalityFilter(mergedState.riderNationalityFilter);
    }
    if (mergedState.includeWithdrawnRiders !== undefined) {
      setIncludeWithdrawnRiders(mergedState.includeWithdrawnRiders);
    }
    if (mergedState.riderSort !== undefined) {
      setRiderSort(mergedState.riderSort);
    }
    if (mergedState.detailStageFilter !== undefined) {
      setDetailStageFilter(mergedState.detailStageFilter);
    }
    if (mergedState.riderPreviewStageFilter !== undefined) {
      setRiderPreviewStageFilter(mergedState.riderPreviewStageFilter);
    }

    setIsDashboardStateHydrated(true);
  }, []);

  useEffect(() => {
    if (!isDashboardStateHydrated || typeof window === "undefined") {
      return;
    }

    const dashboardState = {
      activeView,
      standingsPlayerQuery,
      standingsTeamFilter,
      standingsSort,
      riderSearchQuery,
      riderNationalityFilter,
      includeWithdrawnRiders,
      riderSort,
      detailStageFilter,
      riderPreviewStageFilter
    };

    saveDashboardState(window.localStorage, dashboardState);

    const nextSearch = buildDashboardUrlSearch(window.location.search, dashboardState);
    const nextUrl = `${window.location.pathname}${nextSearch}${window.location.hash}`;
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextUrl !== currentUrl) {
      window.history.replaceState(null, "", nextUrl);
    }
  }, [
    activeView,
    detailStageFilter,
    includeWithdrawnRiders,
    isDashboardStateHydrated,
    riderNationalityFilter,
    riderSort,
    riderPreviewStageFilter,
    riderSearchQuery,
    standingsPlayerQuery,
    standingsSort,
    standingsTeamFilter
  ]);

  const loadCurrentEditionData = async (view: AppView, editionId: number | null = browsedEditionId) => {
    setIsLoading(true);
    setErrorMessage("");
    setActiveView(view);
    setBrowsedEditionId(editionId);
    setStandings([]);
    setRiders([]);
    setSelectedPlayerDetail(null);
    setSelectedRider(null);
    setPublicSubmission(null);
    setPublicSubmissionMessage("");
    setPublishedStage(null);
    setPublishedFinal(null);
    setPublishedResultsMessage("");
    setIsAvailableRidersOpen(false);
    setIsPredictionRidersOpen(false);
    setAdminRiderFile(null);
    applyEntryResponse(null);
    applyPredictions({});

    try {
      const edition = editionId === null ? await apiClient.getCurrentEdition() : await apiClient.getEdition(editionId);
      setActiveEditionId(edition.editionId);
      setAdminContext(edition);

      if (view === VIEW_STANDINGS) {
        const standingsResponse = await apiClient.getStandings(edition.editionId);
        setEditionLabel(formatEditionLabel(edition.year, standingsResponse.stage));
        setStandings(standingsResponse.standings);
        setStandingsPlayerQuery("");
        setStandingsTeamFilter(ALL_TEAMS_FILTER);
        setStandingsSort(STANDINGS_SORT_RANK);
      } else if (view === VIEW_RIDERS) {
        const riderResponse = await apiClient.listRiders(edition.editionId);
        setEditionLabel(formatEditionLabel(edition.year, edition.currentStage));
        setRiders(riderResponse.riders);
        setRiderSort(RIDER_SORT_NAME);
      } else if (view === VIEW_ENTRY) {
        const riderResponse = await apiClient.listRiders(edition.editionId);
        setEditionLabel(formatEditionLabel(edition.year, edition.currentStage));
        setRiders(riderResponse.riders);
        await loadCurrentPlayerEntry(edition.editionId);
        await loadCurrentPredictionsStatus(edition.editionId);
        await loadCurrentPlayerProfile();
      } else {
        const riderResponse = await apiClient.listRiders(edition.editionId);
        setRiders(riderResponse.riders);
        setEditionLabel(formatEditionLabel(edition.year, edition.currentStage));
        setAdminEntryDeadline(toDateTimeLocalValue(edition.entryDeadline));
        setAdminReserveBudget(String(edition.reserveBudget));
        setAdminRequiredNationality(edition.requiredNationality);
        setAdminDoublePointsStages(edition.doublePointsStages.join(","));
      }

      if (view === VIEW_RIDERS) {
        setSelectedPlayerDetail(null);
        setDetailStageFilter(ALL_STAGES_FILTER);
      } else if (view === VIEW_STANDINGS) {
        setSelectedRider(null);
        setSelectedRiderScorePreview([]);
        setRiderPreviewErrorMessage("");
        setRiderPreviewStageFilter(ALL_RIDER_PREVIEW_STAGES);
      } else if (view === VIEW_ENTRY) {
        setSelectedPlayerDetail(null);
        setDetailStageFilter(ALL_STAGES_FILTER);
        setSelectedRider(null);
        setSelectedRiderScorePreview([]);
        setRiderPreviewErrorMessage("");
        setRiderPreviewStageFilter(ALL_RIDER_PREVIEW_STAGES);
      } else {
        setSelectedPlayerDetail(null);
        setSelectedRider(null);
        setSelectedRiderScorePreview([]);
        setRiderPreviewErrorMessage("");
        setRiderPreviewStageFilter(ALL_RIDER_PREVIEW_STAGES);
      }
    } catch (error) {
      const nextErrorMessage = error instanceof Error ? error.message : "Unknown error";
      setEditionLabel("No edition loaded");
      setActiveEditionId(null);
      setStandings([]);
      setRiders([]);
      setSelectedPlayerDetail(null);
      setDetailStageFilter(ALL_STAGES_FILTER);
      setSelectedRider(null);
      setSelectedRiderScorePreview([]);
      setRiderPreviewErrorMessage("");
      setRiderPreviewStageFilter(ALL_RIDER_PREVIEW_STAGES);
      setAdminContext(null);
      applyEntryResponse(null);
      applyPredictions({});
      setHasSavedPredictions(false);
      setEntryFeedback(null);
      setErrorMessage(`Failed to load ${view}: ${nextErrorMessage}`);
    } finally {
      setIsLoading(false);
    }
  };

  const loadCurrentPlayerProfile = async () => {
    setIsLoadingProfile(true);
    setPlayerProfile(null);
    setPlayerDisplayName("");
    setProfileFeedback(null);
    try {
      const profile = await apiClient.getCurrentPlayerProfile();
      setPlayerProfile(profile);
      setPlayerDisplayName(profile.displayName);
    } catch (error) {
      setProfileFeedback({ kind: "error", message: `Failed to load name: ${error instanceof Error ? error.message : "Unknown error"}` });
    } finally {
      setIsLoadingProfile(false);
    }
  };

  const loadPlayerStandingDetail = async (player: StandingRow) => {
    if (activeEditionId === null) {
      return;
    }

    setIsLoadingDetail(true);
    setErrorMessage("");
    setPublicSubmission(null);
    setPublicSubmissionMessage("");

    try {
      const detail = await apiClient.getPlayerStandingDetail(activeEditionId, player.playerId);
      setSelectedPlayerDetail(detail);
      setDetailStageFilter(ALL_STAGES_FILTER);
      try {
        const [submission, riderList] = await Promise.all([
          apiClient.getSubmittedEntry(activeEditionId, player.playerId),
          apiClient.listRiders(activeEditionId)
        ]);
        setPublicSubmission(submission);
        setRiders(riderList.riders);
      } catch {
        setPublicSubmissionMessage("Accepted entry and predictions are not available.");
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      setSelectedPlayerDetail(null);
      setErrorMessage(`Failed to load player detail: ${errorMessage}`);
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const loadRiderScorePreview = async (rider: RiderSummary, mode: "toggle" | "open" = "toggle") => {
    if (activeEditionId === null) {
      return;
    }

    if (mode === "toggle" && selectedRider?.riderId === rider.riderId) {
      setSelectedRider(null);
      setSelectedRiderScorePreview([]);
      setRiderPreviewErrorMessage("");
      setRiderPreviewStageFilter(ALL_RIDER_PREVIEW_STAGES);
      return;
    }

    setIsLoadingRiderPreview(true);
    setRiderPreviewErrorMessage("");
    setRiderPreviewStageFilter(ALL_RIDER_PREVIEW_STAGES);
    setSelectedRider(rider);

    try {
      const standingsResponse = await apiClient.getStandings(activeEditionId);
      const sampledPlayers = standingsResponse.standings.slice(0, RIDER_PREVIEW_PLAYER_LIMIT);
      const playerDetails = await Promise.all(
        sampledPlayers.map((standing) => apiClient.getPlayerStandingDetail(activeEditionId, standing.playerId))
      );

      setSelectedRiderScorePreview(buildRiderStageScorePreview(playerDetails, rider.riderId));
    } catch (error) {
      const nextErrorMessage = error instanceof Error ? error.message : "Unknown error";
      setSelectedRiderScorePreview([]);
      setRiderPreviewErrorMessage(`Failed to load rider preview: ${nextErrorMessage}`);
    } finally {
      setIsLoadingRiderPreview(false);
    }
  };

  const openPlayerDetailFromRiderPreview = async (playerId: number) => {
    if (activeEditionId === null) {
      return;
    }

    setErrorMessage("");
    setActiveView(VIEW_STANDINGS);

    let nextStandings = standings;
    if (nextStandings.length === 0) {
      setIsLoading(true);
      try {
        const standingsResponse = await apiClient.getStandings(activeEditionId);
        setStandings(standingsResponse.standings);
        nextStandings = standingsResponse.standings;
      } catch (error) {
        const nextErrorMessage = error instanceof Error ? error.message : "Unknown error";
        setErrorMessage(`Failed to load standings for player detail: ${nextErrorMessage}`);
        return;
      } finally {
        setIsLoading(false);
      }
    }

    const selectedStanding = nextStandings.find((standing) => standing.playerId === playerId);
    if (selectedStanding === undefined) {
      setErrorMessage("Player is no longer present in the current published standings.");
      return;
    }

    await loadPlayerStandingDetail(selectedStanding);
  };

  const openRiderFromPlayerDetail = async (riderId: number) => {
    if (activeEditionId === null) {
      return;
    }

    setErrorMessage("");
    setActiveView(VIEW_RIDERS);

    let nextRiders = riders;
    if (nextRiders.length === 0) {
      setIsLoading(true);
      try {
        const riderResponse = await apiClient.listRiders(activeEditionId);
        setRiders(riderResponse.riders);
        nextRiders = riderResponse.riders;
      } catch (error) {
        const nextErrorMessage = error instanceof Error ? error.message : "Unknown error";
        setErrorMessage(`Failed to load riders for detail jump: ${nextErrorMessage}`);
        return;
      } finally {
        setIsLoading(false);
      }
    }

    const selectedDetailRider = nextRiders.find((rider) => rider.riderId === riderId);
    if (selectedDetailRider === undefined) {
      setErrorMessage("Rider from player detail is not available in the current edition rider list.");
      return;
    }

    setRiderSearchQuery(selectedDetailRider.name);
    setRiderNationalityFilter(ALL_NATIONALITIES);
    setIncludeWithdrawnRiders(true);
    await loadRiderScorePreview(selectedDetailRider, "open");
  };

  const applyEntryResponse = (entry: EntryResponse | null) => {
    setPlayerEntry(entry);
    setEntryTeamName(entry?.teamName ?? "");
    setEntrySelectedRiderIds(Array.from({ length: ENTRY_TEAM_SIZE }, (_, index) => entry?.riderIds[index] ?? null));
    setEntryTargetPosition(Math.min(entry?.riderIds.length ?? 0, ENTRY_TEAM_SIZE - 1));
    setEntryFinisherCountPrediction(
      entry?.finisherCountPrediction !== null && entry?.finisherCountPrediction !== undefined
        ? String(entry.finisherCountPrediction)
        : ""
    );
  };

  const applyPredictions = (predictionMap: Partial<Record<ClassificationType, number[]>>) => {
    setPredictionSlots({
      GENERAL: toPredictionSlots(predictionMap[CLASSIFICATION_GENERAL] ?? []),
      POINTS: toPredictionSlots(predictionMap[CLASSIFICATION_POINTS] ?? []),
      MOUNTAINS: toPredictionSlots(predictionMap[CLASSIFICATION_MOUNTAINS] ?? [])
    });
    setPredictionTarget({ classification: CLASSIFICATION_GENERAL, position: Math.min(predictionMap[CLASSIFICATION_GENERAL]?.length ?? 0, TOP_PREDICTION_COUNT - 1) });
    setHasUnsavedPredictionChanges(false);
  };

  const loadCurrentPlayerEntry = async (editionId: number) => {
    setIsLoadingEntry(true);
    setEntryFeedback(null);

    try {
      const entry = await apiClient.getCurrentEntry(editionId);
      applyEntryResponse(entry);
      setEntryFeedback({ message: `Loaded saved ${entry.status.toLowerCase()} entry.`, kind: "info" });
    } catch (error) {
      if (isNotFoundError(error)) {
        applyEntryResponse(null);
        setEntryFeedback({ message: "No saved entry found yet. Build your team and save a draft.", kind: "info" });
      } else {
        const nextErrorMessage = error instanceof Error ? error.message : "Unknown error";
        setEntryFeedback({ message: `Failed to load current entry: ${nextErrorMessage}`, kind: "error" });
      }
    } finally {
      setIsLoadingEntry(false);
    }
  };

  const loadCurrentPredictionsStatus = async (editionId: number) => {
    try {
      const response = await apiClient.getCurrentPredictions(editionId);
      const predictionMap: Partial<Record<ClassificationType, number[]>> = {};
      response.predictions.forEach((prediction) => {
        predictionMap[prediction.classification] = prediction.riderIds;
      });
      applyPredictions(predictionMap);
      setHasSavedPredictions(true);
    } catch (error) {
      if (isNotFoundError(error)) {
        applyPredictions({});
        setHasSavedPredictions(false);
      } else {
        setHasSavedPredictions(false);
        const nextErrorMessage = error instanceof Error ? error.message : "Unknown error";
        setEntryFeedback({ message: `Failed to check saved predictions: ${nextErrorMessage}`, kind: "error" });
      }
    }
  };

  const addRiderToPrediction = (riderId: number) => {
    const { classification, position } = predictionTarget;
    const next = [...predictionSlots[classification]];
    if (next.includes(riderId)) return;
    next[position] = riderId;
    setPredictionSlots((previous) => ({ ...previous, [classification]: next }));
    const nextEmpty = next.findIndex((id, index) => index > position && id === null);
    const firstEmpty = next.findIndex((id) => id === null);
    if (nextEmpty !== -1 || firstEmpty !== -1) {
      setPredictionTarget({ classification, position: nextEmpty !== -1 ? nextEmpty : firstEmpty });
    }
    setHasUnsavedPredictionChanges(true);
    setEntryFeedback(null);
    setIsPredictionRidersOpen(false);
  };

  const removeRiderFromPrediction = (classification: ClassificationType, position: number) => {
    setPredictionSlots((previous) => ({
      ...previous, [classification]: previous[classification].map((id, index) => index === position ? null : id)
    }));
    setPredictionTarget({ classification, position });
    setHasUnsavedPredictionChanges(true);
    setEntryFeedback(null);
  };

  const savePredictionsDraft = async () => {
    if (activeEditionId === null) {
      setEntryFeedback({ message: "Load the current edition before saving predictions.", kind: "error" });
      return;
    }

    const generalRiderIds = predictionIdsForSave(predictionSlots[CLASSIFICATION_GENERAL]);
    const pointsRiderIds = predictionIdsForSave(predictionSlots[CLASSIFICATION_POINTS]);
    const mountainsRiderIds = predictionIdsForSave(predictionSlots[CLASSIFICATION_MOUNTAINS]);

    if (generalRiderIds === null || pointsRiderIds === null || mountainsRiderIds === null) {
      setEntryFeedback({ message: "Fill earlier prediction places before saving; gaps cannot be saved.", kind: "error" });
      return;
    }

    const request: SavePredictionsRequest = {
      predictions: [
        { classification: CLASSIFICATION_GENERAL, riderIds: generalRiderIds },
        { classification: CLASSIFICATION_POINTS, riderIds: pointsRiderIds },
        { classification: CLASSIFICATION_MOUNTAINS, riderIds: mountainsRiderIds }
      ]
    };

    setIsSavingPredictions(true);
    setEntryFeedback(null);
    let saveRequestSucceeded = false;
    try {
      await apiClient.savePredictions(activeEditionId, request);
      saveRequestSucceeded = true;
      const saved = await apiClient.getCurrentPredictions(activeEditionId);

      const predictionMap: Partial<Record<ClassificationType, number[]>> = {};
      saved.predictions.forEach((prediction) => {
        predictionMap[prediction.classification] = prediction.riderIds;
      });
      applyPredictions(predictionMap);
      setHasSavedPredictions(true);

      if (!predictionsMatchRequest(saved, request)) {
        setEntryFeedback({
          message: "Predictions were accepted, but the saved values did not match. Review the reloaded lists and try again.",
          kind: "error"
        });
        return;
      }

      setEntryFeedback({ message: "Predictions saved and verified.", kind: "info" });
    } catch (error) {
      const nextErrorMessage = error instanceof Error ? error.message : "Unknown error";
      const prefix = saveRequestSucceeded
        ? "Predictions were accepted, but saved values could not be verified"
        : "Save predictions failed";
      setEntryFeedback({ message: `${prefix}: ${nextErrorMessage}`, kind: "error" });
    } finally {
      setIsSavingPredictions(false);
    }
  };

  const addRiderToEntry = (riderId: number) => {
    if (entrySelectedRiderIds.includes(riderId)) {
      return;
    }
    setEntryFeedback(null);
    const next = [...entrySelectedRiderIds];
    next[entryTargetPosition] = riderId;
    setEntrySelectedRiderIds(next);
    const nextEmpty = next.findIndex((id, index) => index > entryTargetPosition && id === null);
    const firstEmpty = next.findIndex((id) => id === null);
    if (nextEmpty !== -1 || firstEmpty !== -1) {
      setEntryTargetPosition(nextEmpty !== -1 ? nextEmpty : firstEmpty);
    }
    setIsAvailableRidersOpen(false);
  };

  const removeRiderFromEntry = (positionIndex: number) => {
    setEntryFeedback(null);
    setEntrySelectedRiderIds((previous) => previous.map((id, index) => index === positionIndex ? null : id));
    setEntryTargetPosition(positionIndex);
  };

  const savePlayerEntryDraft = async () => {
    if (activeEditionId === null || adminContext === null) {
      setEntryFeedback({ message: "Load the current edition before saving a draft.", kind: "error" });
      return;
    }

    if (isLoadingProfile || playerProfile === null) {
      setEntryFeedback({ message: "Load your name before saving a draft.", kind: "error" });
      return;
    }

    setProfileFeedback(null);
    const normalizedDisplayName = playerDisplayName.trim();
    if (normalizedDisplayName === "" || playerDisplayName.length > DISPLAY_NAME_MAX_LENGTH) {
      setProfileFeedback({ kind: "error", message: `Name must contain 1 to ${DISPLAY_NAME_MAX_LENGTH} characters and cannot be blank.` });
      return;
    }

    const normalizedTeamName = entryTeamName.trim();
    if (normalizedTeamName === "") {
      setEntryFeedback({ message: "Team name is required.", kind: "error" });
      return;
    }

    if (selectedEntryRiderCount !== ENTRY_TEAM_SIZE) {
      setEntryFeedback({ message: `Select exactly ${ENTRY_TEAM_SIZE} riders before saving.`, kind: "error" });
      return;
    }

    if (selectedMainTeamValue > MAIN_TEAM_BUDGET) {
      setEntryFeedback({
        message: `Main team value ${selectedMainTeamValue} exceeds budget ${MAIN_TEAM_BUDGET} for positions 1-${MAIN_TEAM_LAST_POSITION}.`,
        kind: "error"
      });
      return;
    }

    if (selectedReserveValue > adminContext.reserveBudget) {
      setEntryFeedback({
        message: `Reserve value ${selectedReserveValue} exceeds reserve budget ${adminContext.reserveBudget} for positions ${RESERVE_START_POSITION}-${KLUNS_POSITION - 1}.`,
        kind: "error"
      });
      return;
    }

    if (requiredNationalityRider === null || requiredNationalityRider === undefined) {
      setEntryFeedback({ message: `Position ${REQUIRED_NATIONALITY_POSITION} must be filled.`, kind: "error" });
      return;
    }

    if (!hasRequiredNationalityAtPosition) {
      setEntryFeedback({
        message: `Position ${REQUIRED_NATIONALITY_POSITION} must have nationality ${adminContext.requiredNationality}.`,
        kind: "error"
      });
      return;
    }

    let parsedFinisherCountPrediction: number | null = null;
    const normalizedFinisherCountPrediction = entryFinisherCountPrediction.trim();
    if (normalizedFinisherCountPrediction !== "") {
      const parsedValue = Number(normalizedFinisherCountPrediction);
      if (!Number.isInteger(parsedValue) || parsedValue < 0) {
        setEntryFeedback({ message: "Finisher count prediction must be a non-negative integer.", kind: "error" });
        return;
      }
      parsedFinisherCountPrediction = parsedValue;
    }

    setIsSavingEntry(true);
    setEntryFeedback(null);
    try {
      const savedEntry = await apiClient.saveEntryDraft(activeEditionId, {
        displayName: normalizedDisplayName,
        teamName: normalizedTeamName,
        riderIds: entrySelectedRiderIds.filter((id): id is number => id !== null),
        finisherCountPrediction: parsedFinisherCountPrediction
      });
      applyEntryResponse(savedEntry);
      setPlayerProfile({ ...playerProfile, displayName: normalizedDisplayName });
      setPlayerDisplayName(normalizedDisplayName);
      setEntryFeedback({ message: "Draft entry saved.", kind: "info" });
    } catch (error) {
      const nextErrorMessage = error instanceof Error ? error.message : "Unknown error";
      setEntryFeedback({ message: `Save draft failed: ${nextErrorMessage}`, kind: "error" });
    } finally {
      setIsSavingEntry(false);
    }
  };

  const submitPlayerEntry = async () => {
    if (activeEditionId === null) {
      setEntryFeedback({ message: "Load the current edition before submitting.", kind: "error" });
      return;
    }

    if (playerEntry === null) {
      setEntryFeedback({ message: "Save your draft entry before submitting.", kind: "error" });
      return;
    }

    if (!hasSavedPredictions) {
      setEntryFeedback({ message: "Save predictions before submitting your entry.", kind: "error" });
      return;
    }

    setIsSavingEntry(true);
    setEntryFeedback(null);
    try {
      const submittedEntry = await apiClient.submitEntry(activeEditionId);
      applyEntryResponse(submittedEntry);
      setEntryFeedback({ message: "Entry submitted.", kind: "info" });
    } catch (error) {
      const nextErrorMessage = error instanceof Error ? error.message : "Unknown error";
      setEntryFeedback({ message: `Submit entry failed: ${nextErrorMessage}`, kind: "error" });
    } finally {
      setIsSavingEntry(false);
    }
  };

  const parseAdminEditionId = (action: AdminAction): number | null => {
    if (adminContext === null || !adminContext.isActive) {
      setAdminFeedback({ action, message: "Load the active edition before making changes.", kind: "error" });
      return null;
    }

    return adminContext.editionId;
  };

  const loadPublishedStage = async () => {
    const stage = Number(publishedStageNumber);
    if (activeEditionId === null || !Number.isInteger(stage) || stage < 1 || stage > 21) {
      setPublishedResultsMessage("Select a stage from 1 to 21.");
      return;
    }
    setPublishedStage(null);
    setPublishedResultsMessage("");
    setIsLoadingPublishedResults(true);
    try {
      setPublishedStage(await apiClient.getPublishedStageResult(activeEditionId, stage));
    } catch {
      setPublishedResultsMessage("No published result is available for this stage.");
    } finally {
      setIsLoadingPublishedResults(false);
    }
  };

  const loadPublishedFinal = async () => {
    if (activeEditionId === null) return;
    setPublishedFinal(null);
    setPublishedResultsMessage("");
    setIsLoadingPublishedResults(true);
    try {
      const [result, riderList] = await Promise.all([
        apiClient.getPublishedFinalResults(activeEditionId), apiClient.listRiders(activeEditionId)
      ]);
      setPublishedFinal(result);
      setRiders(riderList.riders);
    } catch {
      setPublishedResultsMessage("No published final results are available.");
    } finally {
      setIsLoadingPublishedResults(false);
    }
  };

  const riderName = (id: number) => riders.find((rider) => rider.riderId === id)?.name ?? `Rider ${id}`;

  const refreshEditionList = async () => {
    try {
      setEditions((await apiClient.listEditions()).editions);
      setErrorMessage("");
    } catch (error) {
      setErrorMessage(`Failed to load editions: ${error instanceof Error ? error.message : "Unknown error"}`);
    }
  };

  const createEdition = async () => {
    const parsedYear = Number(adminEditionYear);
    if (!Number.isInteger(parsedYear) || parsedYear < 2020) {
      setAdminFeedback({
        action: "createEdition",
        message: "Edition year must be an integer from 2020 onward.",
        kind: "error"
      });
      return;
    }

    setIsLoadingAdmin(true);
    setActiveAdminAction("createEdition");
    setAdminFeedback(null);
    try {
      const response = await apiClient.createEdition({ year: parsedYear });
      setBrowsedEditionId(null);
      await loadCurrentEditionData(VIEW_ADMIN, null);
      try {
        setEditions((await apiClient.listEditions()).editions);
      } catch {
        setEditions([]);
      }
      setAdminFeedback({
        action: "createEdition",
        message: `Edition ${response.year} created and active.`,
        kind: "info"
      });
    } catch (error) {
      const nextError = error instanceof Error ? error.message : "Unknown error";
      setAdminFeedback({ action: "createEdition", message: `Create edition failed: ${nextError}`, kind: "error" });
    } finally {
      setIsLoadingAdmin(false);
      setActiveAdminAction(null);
    }
  };

  const importRiders = async () => {
    const editionId = parseAdminEditionId("riderImport");
    if (editionId === null) return;
    if (adminRiderFile === null) {
      setAdminFeedback({ action: "riderImport", message: "Choose an Excel workbook first.", kind: "error" });
      return;
    }
    setIsLoadingAdmin(true);
    setActiveAdminAction("riderImport");
    setAdminFeedback(null);
    try {
      const result = await apiClient.importRiders(editionId, adminRiderFile);
      if (result.status === "REJECTED") {
        setAdminFeedback({ action: "riderImport", message: `Import rejected: ${(result.errors ?? []).join(" ")}`, kind: "error" });
      } else {
        setAdminFeedback({ action: "riderImport", message: `Imported ${result.rowsProcessed} riders.`, kind: "info" });
        try {
          setRiders((await apiClient.listRiders(editionId)).riders);
        } catch {
          setAdminFeedback({ action: "riderImport", message: `Imported ${result.rowsProcessed} riders, but the list could not be refreshed.`, kind: "error" });
        }
      }
    } catch (error) {
      setAdminFeedback({ action: "riderImport", message: `Rider import failed: ${error instanceof Error ? error.message : "Unknown error"}`, kind: "error" });
    } finally {
      setIsLoadingAdmin(false);
      setActiveAdminAction(null);
    }
  };

  const saveEditionDeadline = async () => {
    const editionId = parseAdminEditionId("entryDeadline");
    if (editionId === null) {
      return;
    }

    if (adminEntryDeadline.trim() === "") {
      setAdminFeedback({ action: "entryDeadline", message: "Entry deadline is required.", kind: "error" });
      return;
    }

    const asDate = new Date(adminEntryDeadline);
    if (Number.isNaN(asDate.getTime())) {
      setAdminFeedback({ action: "entryDeadline", message: "Entry deadline must be a valid date and time.", kind: "error" });
      return;
    }

    setIsLoadingAdmin(true);
    setActiveAdminAction("entryDeadline");
    setAdminFeedback(null);
    try {
      const response = await apiClient.updateEditionDeadline(editionId, { entryDeadline: asDate.toISOString() });
      setAdminContext((previous) =>
        previous !== null && previous.editionId === response.editionId
          ? { ...previous, entryDeadline: response.entryDeadline }
          : previous
      );
      setAdminFeedback({ action: "entryDeadline", message: `Deadline updated for edition ${response.editionId}.`, kind: "info" });
    } catch (error) {
      const nextError = error instanceof Error ? error.message : "Unknown error";
      setAdminFeedback({ action: "entryDeadline", message: `Update deadline failed: ${nextError}`, kind: "error" });
    } finally {
      setIsLoadingAdmin(false);
      setActiveAdminAction(null);
    }
  };

  const saveReserveBudget = async () => {
    const editionId = parseAdminEditionId("reserveBudget");
    if (editionId === null) {
      return;
    }

    const parsedBudget = Number(adminReserveBudget);
    if (!Number.isInteger(parsedBudget) || parsedBudget < 0) {
      setAdminFeedback({ action: "reserveBudget", message: "Reserve budget must be a non-negative integer.", kind: "error" });
      return;
    }

    setIsLoadingAdmin(true);
    setActiveAdminAction("reserveBudget");
    setAdminFeedback(null);
    try {
      const response = await apiClient.updateReserveBudget(editionId, { reserveBudget: parsedBudget });
      setAdminContext((previous) =>
        previous !== null && previous.editionId === response.editionId
          ? { ...previous, reserveBudget: response.reserveBudget }
          : previous
      );
      setAdminFeedback({
        action: "reserveBudget",
        message: `Reserve budget set to ${response.reserveBudget} for edition ${response.editionId}.`,
        kind: "info"
      });
    } catch (error) {
      const nextError = error instanceof Error ? error.message : "Unknown error";
      setAdminFeedback({ action: "reserveBudget", message: `Update reserve budget failed: ${nextError}`, kind: "error" });
    } finally {
      setIsLoadingAdmin(false);
      setActiveAdminAction(null);
    }
  };

  const saveRequiredNationality = async () => {
    const editionId = parseAdminEditionId("requiredNationality");
    if (editionId === null) {
      return;
    }

    const normalizedNationality = adminRequiredNationality.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(normalizedNationality)) {
      setAdminFeedback({ action: "requiredNationality", message: "Required nationality must be a 3-letter code.", kind: "error" });
      return;
    }

    setIsLoadingAdmin(true);
    setActiveAdminAction("requiredNationality");
    setAdminFeedback(null);
    try {
      const response = await apiClient.updateRequiredNationality(editionId, { requiredNationality: normalizedNationality });
      setAdminContext((previous) =>
        previous !== null && previous.editionId === response.editionId
          ? { ...previous, requiredNationality: response.requiredNationality }
          : previous
      );
      setAdminRequiredNationality(response.requiredNationality);
      setAdminFeedback({
        action: "requiredNationality",
        message: `Required nationality set to ${response.requiredNationality} for edition ${response.editionId}.`,
        kind: "info"
      });
    } catch (error) {
      const nextError = error instanceof Error ? error.message : "Unknown error";
      setAdminFeedback({
        action: "requiredNationality",
        message: `Update required nationality failed: ${nextError}`,
        kind: "error"
      });
    } finally {
      setIsLoadingAdmin(false);
      setActiveAdminAction(null);
    }
  };

  const saveDoublePointsStages = async () => {
    const editionId = parseAdminEditionId("doublePointsStages");
    if (editionId === null) {
      return;
    }

    const parsedStages = Array.from(
      new Set(
        adminDoublePointsStages
          .split(",")
          .map((value) => Number(value.trim()))
          .filter((value) => Number.isInteger(value))
      )
    );

    if (parsedStages.length === 0 || parsedStages.some((stage) => stage < 1 || stage > 21)) {
      setAdminFeedback({
        action: "doublePointsStages",
        message: "Double points stages must contain one or more integers between 1 and 21.",
        kind: "error"
      });
      return;
    }

    const normalizedStages = parsedStages.sort((left, right) => left - right);

    setIsLoadingAdmin(true);
    setActiveAdminAction("doublePointsStages");
    setAdminFeedback(null);
    try {
      const response = await apiClient.updateDoublePointsStages(editionId, { doublePointsStages: normalizedStages });
      setAdminContext((previous) =>
        previous !== null && previous.editionId === response.editionId
          ? { ...previous, doublePointsStages: response.doublePointsStages }
          : previous
      );
      setAdminDoublePointsStages(response.doublePointsStages.join(","));
      setAdminFeedback({
        action: "doublePointsStages",
        message: `Double points stages updated for edition ${response.editionId}.`,
        kind: "info"
      });
    } catch (error) {
      const nextError = error instanceof Error ? error.message : "Unknown error";
      setAdminFeedback({
        action: "doublePointsStages",
        message: `Update double points stages failed: ${nextError}`,
        kind: "error"
      });
    } finally {
      setIsLoadingAdmin(false);
      setActiveAdminAction(null);
    }
  };

  const renderAdminFeedback = (action: AdminAction) => {
    if (adminFeedback === null || adminFeedback.action !== action) {
      return null;
    }

    const className = adminFeedback.kind === "error" ? "message message--error admin-card__message" : "message message--info admin-card__message";
    return (
      <p id={getAdminFeedbackId(action)} className={className} role="status" aria-live="polite" aria-atomic="true">
        {adminFeedback.message}
      </p>
    );
  };

  return (
    <main className="app-shell">
      <section className="hero">
        <div className="hero__topline">
          <div>
            <h1>Tour Frontend</h1>
            <p className="hero__copy">
              Load standings and riders for the current edition, inspect stage history, and review rider-level score
              contributions.
            </p>
          </div>

          <div className="view-toggle" role="tablist" aria-label="Dashboard view selector">
            <button
              type="button"
              className={`view-toggle__button ${activeView === VIEW_STANDINGS ? "view-toggle__button--active" : ""}`}
              onClick={() => {
                void loadCurrentEditionData(VIEW_STANDINGS);
              }}
              disabled={isLoading}
              role="tab"
              aria-selected={activeView === VIEW_STANDINGS}
            >
              Standings
            </button>
            <button
              type="button"
              className={`view-toggle__button ${activeView === VIEW_RIDERS ? "view-toggle__button--active" : ""}`}
              onClick={() => {
                void loadCurrentEditionData(VIEW_RIDERS);
              }}
              disabled={isLoading}
              role="tab"
              aria-selected={activeView === VIEW_RIDERS}
            >
              Riders
            </button>
            <button
              type="button"
              className={`view-toggle__button ${activeView === VIEW_ENTRY ? "view-toggle__button--active" : ""}`}
              onClick={() => {
                void loadCurrentEditionData(VIEW_ENTRY);
              }}
              disabled={isLoading}
              role="tab"
              aria-selected={activeView === VIEW_ENTRY}
            >
              My Team
            </button>
            <button
              type="button"
              className={`view-toggle__button ${activeView === VIEW_ADMIN ? "view-toggle__button--active" : ""}`}
              onClick={() => {
                void loadCurrentEditionData(VIEW_ADMIN);
              }}
              disabled={isLoading}
              role="tab"
              aria-selected={activeView === VIEW_ADMIN}
            >
              Admin
            </button>
          </div>

          <div className="toolbar">
            <label className="rider-filter">
              <span>Browse edition</span>
              <select
                value={browsedEditionId ?? "current"}
                disabled={isLoading || isLoadingDetail || isLoadingRiderPreview || isLoadingAdmin || isSavingEntry || isSavingPredictions || isLoadingPublishedResults}
                onChange={(event) => {
                  const value = event.target.value;
                  void loadCurrentEditionData(activeView, value === "current" ? null : Number(value));
                }}
              >
                <option value="current">Current active edition</option>
                {editions.map((edition) => (
                  <option value={edition.editionId} key={edition.editionId}>
                    {edition.year} — {edition.isActive ? "Active" : "Historical (read-only)"}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className="toolbar__button toolbar__button--secondary"
              onClick={() => { void refreshEditionList(); }}>Refresh editions</button>
            <button
              type="button"
              className="toolbar__button"
              onClick={() => {
                void loadCurrentEditionData(activeView);
              }}
              disabled={isLoading}
            >
              {isLoading
                ? "Loading..."
                : activeView === VIEW_STANDINGS
                  ? standings.length > 0
                    ? "Refresh Standings"
                    : "Load Current Standings"
                  : activeView === VIEW_RIDERS
                    ? riders.length > 0
                      ? "Refresh Riders"
                      : "Load Riders"
                    : activeView === VIEW_ENTRY
                      ? activeEditionId !== null
                        ? "Refresh My Team"
                        : "Load My Team"
                    : activeEditionId !== null
                      ? "Refresh Admin Context"
                      : "Load Admin Context"}
            </button>
            {selectedPlayerDetail !== null && (
              <button
                type="button"
                className="toolbar__button toolbar__button--secondary"
                onClick={() => {
                  setSelectedPlayerDetail(null);
                }}
              >
                Clear detail
              </button>
            )}
            {hasAnyActiveDashboardFilters && (
              <button
                type="button"
                className="toolbar__button toolbar__button--secondary"
                onClick={resetDashboardFilters}
              >
                Reset dashboard filters
              </button>
            )}
          </div>
        </div>

        <div className="status-card" aria-live="polite">
          <div>
            <p className="status-card__label">Viewed edition {adminContext !== null ? (adminContext.isActive ? "(active)" : "(historical, read-only)") : ""}</p>
            <p className="status-card__value">{editionLabel}</p>
          </div>
          <div>
            <p className="status-card__label">Detail state</p>
            <p className="status-card__value">
              {isLoadingDetail
                ? "Loading player detail..."
                : activeView === VIEW_ENTRY
                  ? playerEntry !== null
                    ? `Entry status ${playerEntry.status}`
                    : "No team entry saved"
                : selectedPlayerDetail !== null
                  ? `Showing ${selectedPlayerDetail.player.playerName}`
                  : "No player selected"}
            </p>
          </div>
        </div>
      </section>

      {errorMessage !== "" && <p className="message message--error">{errorMessage}</p>}

      {activeView === VIEW_STANDINGS && standings.length === 0 && errorMessage === "" && !isLoading && (
        <p className="message message--info">
          Click <strong>Load Current Standings</strong> to fetch the latest public API data.
        </p>
      )}

      {activeView === VIEW_RIDERS && riders.length === 0 && errorMessage === "" && !isLoading && (
        <p className="message message--info">
          Click <strong>Load Riders</strong> to fetch the current edition rider catalog.
        </p>
      )}

      {activeView === VIEW_ADMIN && activeEditionId === null && errorMessage === "" && !isLoading && (
        <p className="message message--info">
          Click <strong>Load Admin Context</strong> to resolve the current edition before applying admin updates.
        </p>
      )}

      {activeView === VIEW_ENTRY && activeEditionId === null && errorMessage === "" && !isLoading && (
        <p className="message message--info">
          Click <strong>Load My Team</strong> to open the rider catalog and your current entry draft.
        </p>
      )}

      {activeView === VIEW_STANDINGS && standings.length > 0 && (
        <section className="panel">
          <div className="panel__header">
            <div>
              <h2 className="panel__title">Standings</h2>
              <p className="panel__subtitle">Rank, player, team, and total points from the live API response.</p>
            </div>
            <div className="panel__chips">
              {hasActiveStandingsFilters && <span className="active-chip">Filters active</span>}
              <span className="score-chip">
                {filteredStandings.length} / {standings.length} players
              </span>
            </div>
          </div>

          <div className="standings-filters" aria-label="Standings filters">
            <label className="rider-filter">
              <span>Player</span>
              <input
                type="search"
                value={standingsPlayerQuery}
                onChange={(event) => {
                  setStandingsPlayerQuery(event.target.value);
                }}
                placeholder="Search player"
              />
            </label>

            <label className="rider-filter">
              <span>Team</span>
              <select
                value={standingsTeamFilter}
                onChange={(event) => {
                  setStandingsTeamFilter(event.target.value);
                }}
              >
                <option value={ALL_TEAMS_FILTER}>All</option>
                {standingsTeamOptions.map((teamName) => (
                  <option key={teamName} value={teamName}>
                    {teamName}
                  </option>
                ))}
              </select>
            </label>

            <label className="rider-filter">
              <span>Sort</span>
              <select
                value={standingsSort}
                onChange={(event) => {
                  setStandingsSort(event.target.value as StandingsSort);
                }}
              >
                <option value={STANDINGS_SORT_RANK}>Rank</option>
                <option value={STANDINGS_SORT_POINTS_DESC}>Points (high-low)</option>
              </select>
            </label>

            {hasActiveStandingsFilters && (
              <div className="filter-actions">
                <button
                  type="button"
                  className="small-button"
                  onClick={resetStandingsFilters}
                >
                  Reset standings filters
                </button>
              </div>
            )}
          </div>

          {filteredStandings.length > 0 ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Player</th>
                    <th>Team</th>
                    <th>Points</th>
                    <th>Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedStandings.map((row) => (
                    <tr className={selectedPlayerDetail?.player.playerId === row.playerId ? "table-row--active" : ""} key={row.playerId}>
                      <td>{row.rank}</td>
                      <td>{row.playerName}</td>
                      <td>{row.teamName}</td>
                      <td>{row.totalPoints}</td>
                      <td className="button-cell">
                        <button
                          type="button"
                          className={`small-button ${selectedPlayerDetail?.player.playerId === row.playerId ? "small-button--active" : ""}`}
                          onClick={() => {
                            void loadPlayerStandingDetail(row);
                          }}
                          disabled={isLoadingDetail}
                          aria-pressed={selectedPlayerDetail?.player.playerId === row.playerId}
                        >
                          {isLoadingDetail && selectedPlayerDetail?.player.playerId === row.playerId ? "Loading..." : "View"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="empty-state">No standings rows match the active player/team filters.</p>
          )}
        </section>
      )}

      {activeView === VIEW_RIDERS && riders.length > 0 && (
        <section className="panel">
          <div className="panel__header">
            <div>
              <h2 className="panel__title">Riders</h2>
              <p className="panel__subtitle">Browse the edition rider catalog with search and nationality filters.</p>
            </div>
            <div className="panel__chips">
              {hasActiveRiderFilters && <span className="active-chip">Filters active</span>}
              <span className="score-chip">
                {filteredRiders.length} / {riders.length} riders
              </span>
            </div>
          </div>

          <div className="rider-filters" aria-label="Rider filters">
            <label className="rider-filter">
              <span>Name</span>
              <input
                type="search"
                value={riderSearchQuery}
                onChange={(event) => {
                  setRiderSearchQuery(event.target.value);
                }}
                placeholder="Search rider name"
              />
            </label>

            <label className="rider-filter">
              <span>Nationality</span>
              <select
                value={riderNationalityFilter}
                onChange={(event) => {
                  setRiderNationalityFilter(event.target.value);
                }}
              >
                <option value={ALL_NATIONALITIES}>All</option>
                {nationalityOptions.map((nationality) => (
                  <option key={nationality} value={nationality}>
                    {nationality}
                  </option>
                ))}
              </select>
            </label>

            <label className="rider-filter rider-filter--checkbox">
              <input
                type="checkbox"
                checked={includeWithdrawnRiders}
                onChange={(event) => {
                  setIncludeWithdrawnRiders(event.target.checked);
                }}
              />
              <span>Include withdrawn riders</span>
            </label>

            <label className="rider-filter">
              <span>Sort</span>
              <select
                value={riderSort}
                onChange={(event) => {
                  setRiderSort(event.target.value as RiderSort);
                }}
              >
                <option value={RIDER_SORT_NAME}>Name</option>
                <option value={RIDER_SORT_VALUE_DESC}>Value (high-low)</option>
              </select>
            </label>

            {hasActiveRiderFilters && (
              <div className="filter-actions">
                <button
                  type="button"
                  className="small-button"
                  onClick={resetRiderFilters}
                >
                  Reset rider filters
                </button>
              </div>
            )}
          </div>

          {filteredRiders.length > 0 ? (
            <div className="rider-grid">
              {sortedRiders.map((rider) => (
                <article
                  className={`rider-card ${rider.withdrawn ? "rider-card--withdrawn" : ""} ${selectedRider?.riderId === rider.riderId ? "rider-card--active" : ""}`}
                  key={rider.riderId}
                >
                  <header className="rider-card__header">
                    <span className="score-chip">#{rider.gameRiderNumber}</span>
                    {rider.withdrawn && <span className="rider-card__status">Withdrawn</span>}
                  </header>
                  <h3 className="panel__title">{rider.name}</h3>
                  <p className="panel__subtitle">Race bib {rider.raceBibNumber}</p>
                  <dl className="rider-meta">
                    <div>
                      <dt>Value</dt>
                      <dd>{formatRiderValue(rider.value)}</dd>
                    </div>
                    <div>
                      <dt>Nationality</dt>
                      <dd>{rider.nationality}</dd>
                    </div>
                  </dl>
                  <div className="rider-card__actions">
                    <button
                      type="button"
                      className={`small-button ${selectedRider?.riderId === rider.riderId ? "small-button--active" : ""}`}
                      onClick={() => {
                        void loadRiderScorePreview(rider);
                      }}
                      disabled={isLoadingRiderPreview && selectedRider?.riderId === rider.riderId}
                      aria-pressed={selectedRider?.riderId === rider.riderId}
                    >
                      {isLoadingRiderPreview && selectedRider?.riderId === rider.riderId ? "Loading..." : "Preview scores"}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="empty-state">No riders match the active filters.</p>
          )}

          {selectedRider !== null && (
            <section className="rider-preview-drawer" aria-live="polite">
              <div className="panel__header">
                <div>
                  <h3 className="panel__title">Preview scores: {selectedRider.name}</h3>
                  <p className="panel__subtitle">Sampled from the top {RIDER_PREVIEW_PLAYER_LIMIT} standings players.</p>
                </div>
                {hasActiveRiderPreviewStageFilter && <span className="active-chip">Stage filter active</span>}
              </div>

              {riderPreviewStageOptions.length > 0 && (
                <div className="detail-toolbar">
                  <span className="detail-toolbar__label">Filter stages</span>
                  <div className="detail-toolbar__actions">
                    <button
                      type="button"
                      className={`small-button ${riderPreviewStageFilter === ALL_RIDER_PREVIEW_STAGES ? "small-button--active" : ""}`}
                      onClick={() => {
                        setRiderPreviewStageFilter(ALL_RIDER_PREVIEW_STAGES);
                      }}
                      aria-pressed={riderPreviewStageFilter === ALL_RIDER_PREVIEW_STAGES}
                    >
                      All
                    </button>
                    {riderPreviewStageOptions.map((stage) => (
                      <button
                        type="button"
                        className={`small-button ${riderPreviewStageFilter === stage ? "small-button--active" : ""}`}
                        onClick={() => {
                          setRiderPreviewStageFilter(stage);
                        }}
                        key={`rider-preview-stage-${stage}`}
                        aria-pressed={riderPreviewStageFilter === stage}
                      >
                        Stage {stage}
                      </button>
                    ))}
                    {hasActiveRiderPreviewStageFilter && (
                      <button
                        type="button"
                        className="small-button prediction-chip__remove"
                        onClick={() => {
                          setRiderPreviewStageFilter(ALL_RIDER_PREVIEW_STAGES);
                        }}
                      >
                        Clear stage filter
                      </button>
                    )}
                  </div>
                </div>
              )}

              {riderPreviewErrorMessage !== "" && <p className="message message--error">{riderPreviewErrorMessage}</p>}

              {filteredRiderPreviewRows.length > 0 ? (
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Stage</th>
                        <th>Player</th>
                        <th>Position</th>
                        <th>Substitute</th>
                        <th>Points</th>
                        <th>Contributions</th>
                        <th>Detail</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRiderPreviewRows.map((previewRow) => (
                        <tr key={previewRow.key}>
                          <td>{previewRow.stage}</td>
                          <td>{previewRow.playerName}</td>
                          <td>{previewRow.position}</td>
                          <td>{previewRow.substitute ? "Yes" : "No"}</td>
                          <td>{previewRow.points}</td>
                          <td>
                            {previewRow.contributions.length > 0 ? (
                              <ul className="detail-inline-list">
                                {previewRow.contributions.map((contribution) => (
                                  <li key={`${previewRow.key}-${contribution}`}>{contribution}</li>
                                ))}
                              </ul>
                            ) : (
                              <span className="muted">No score contributions recorded.</span>
                            )}
                          </td>
                          <td className="button-cell">
                            <button
                              type="button"
                              className="small-button"
                              onClick={() => {
                                void openPlayerDetailFromRiderPreview(previewRow.playerId);
                              }}
                              disabled={isLoadingDetail || isLoading}
                            >
                              Open detail
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                !isLoadingRiderPreview &&
                riderPreviewErrorMessage === "" && (
                  <p className="empty-state">
                    {selectedRiderScorePreview.length > 0
                      ? "No preview rows match the active stage filter."
                      : "No preview rows found for this rider."}
                  </p>
                )
              )}
            </section>
          )}
        </section>
      )}

      {activeView === VIEW_ENTRY && activeEditionId !== null && adminContext !== null && (
        <section className="panel">
          <div className="panel__header">
            <div>
              <h2 className="panel__title">My Team Entry</h2>
              <p className="panel__subtitle">Select {ENTRY_TEAM_SIZE} riders. Save draft saves your name and team before final submission.</p>
            </div>
          </div>

          {!adminContext.isActive && <p className="message message--info">Historical edition: entries and predictions are read-only.</p>}
          {adminContext.isActive && adminContext.entryDeadline === null && <p className="message message--info">Entry is unavailable until the deadline is configured.</p>}
          {adminContext.isActive ? <fieldset disabled={adminContext.entryDeadline === null || new Date(adminContext.entryDeadline).getTime() <= Date.now()}>

          <div className="entry-form-grid">
            <label className="rider-filter">
              <span>Name</span>
              <input type="text" maxLength={DISPLAY_NAME_MAX_LENGTH} value={playerDisplayName}
                disabled={isLoadingProfile || isSavingEntry || playerProfile === null}
                onChange={(event) => { setPlayerDisplayName(event.target.value); setProfileFeedback(null); }} />
            </label>
            {playerProfile === null && !isLoadingProfile && (
              <div className="entry-form-actions">
                <button type="button" className="small-button" onClick={() => { void loadCurrentPlayerProfile(); }}>Retry loading name</button>
              </div>
            )}
            {profileFeedback !== null && <p role="status" className={`message ${profileFeedback.kind === "error" ? "message--error" : "message--info"}`}>{profileFeedback.message}</p>}
            <label className="rider-filter">
              <span>Team name</span>
              <input
                type="text"
                maxLength={64}
                value={entryTeamName}
                onChange={(event) => {
                  setEntryTeamName(event.target.value);
                }}
                placeholder="My Tour Team"
              />
            </label>

            <label className="rider-filter">
              <span>Finisher count prediction (optional)</span>
              <input
                type="number"
                min={0}
                step={1}
                value={entryFinisherCountPrediction}
                onChange={(event) => {
                  setEntryFinisherCountPrediction(event.target.value);
                }}
                placeholder="e.g. 147"
              />
            </label>

            <div className="entry-form-actions">
              <button
                type="button"
                className="small-button"
                disabled={isSavingEntry || isLoadingEntry || isSavingPredictions || isLoadingProfile || playerProfile === null}
                onClick={() => {
                  void savePlayerEntryDraft();
                }}
              >
                {isSavingEntry ? "Saving..." : "Save draft"}
              </button>
              <button
                type="button"
                className="small-button"
                disabled={isSavingEntry || isLoadingEntry || isSavingPredictions || !canSubmitEntry}
                onClick={() => {
                  void submitPlayerEntry();
                }}
              >
                Submit entry
              </button>
              <button
                type="button"
                className="small-button"
                disabled={isSavingEntry || isLoadingEntry || isSavingPredictions}
                onClick={() => {
                  setEntryFeedback(null);
                  applyEntryResponse(null);
                  applyPredictions({});
                  setPredictionRiderSearchQuery("");
                  setHasSavedPredictions(false);
                }}
              >
                Clear form
              </button>
            </div>
            {entryFeedback !== null && (
              <p className={`message ${entryFeedback.kind === "error" ? "message--error" : "message--info"}`}>{entryFeedback.message}</p>
            )}
          </div>

          <div className="entry-grid">
            <section className="list-card entry-section">
              <div className="entry-section-header">
                <div>
                  <h3>Selected team</h3>
                  <p className="panel__subtitle">Select a position to choose or replace its rider.</p>
                </div>
                <div className="entry-section-summary">
                  <span className={`score-chip ${selectedEntryRiderCount === ENTRY_TEAM_SIZE ? "score-chip--success" : ""}`}>
                    {selectedEntryRiderCount}/{ENTRY_TEAM_SIZE} selected
                  </span>
                  <span className={`score-chip ${selectedMainTeamValue > MAIN_TEAM_BUDGET ? "score-chip--danger" : "score-chip--success"}`}>
                    Main team (1–{MAIN_TEAM_LAST_POSITION}) {selectedMainTeamValue}/{MAIN_TEAM_BUDGET}
                  </span>
                  <span className={`score-chip ${selectedReserveValue > adminContext.reserveBudget ? "score-chip--danger" : "score-chip--success"}`}>
                    Reserves ({RESERVE_START_POSITION}–{KLUNS_POSITION - 1}) {selectedReserveValue}/{adminContext.reserveBudget}
                  </span>
                </div>
              </div>
              <ol className="entry-team-list entry-team-layout">
                {selectedEntryRiders.map((rider, index) => (
                  <li key={`entry-position-${index + 1}`} style={{ gridArea: `position-${index + 1}` }}>
                    <button
                      type="button"
                      className={`entry-position-button ${entryTargetPosition === index ? "entry-position-button--active" : ""}`}
                      aria-label={`Select position ${index + 1}`}
                      aria-pressed={entryTargetPosition === index}
                      disabled={isLoadingEntry || isSavingEntry}
                      onClick={(event) => {
                        availableRidersTriggerRef.current = event.currentTarget;
                        setEntryTargetPosition(index);
                        setIsAvailableRidersOpen(true);
                      }}
                    >
                      <strong>{index + 1}{index === REQUIRED_NATIONALITY_POSITION - 1 ? ` · ${adminContext.requiredNationality}` : index >= RESERVE_START_POSITION - 1 && index < KLUNS_POSITION - 1 ? " · Reserve" : index === KLUNS_POSITION - 1 ? " · Kluns" : ""}</strong>
                      <span>{rider !== null ? `${rider.name} (${rider.nationality}) - ${rider.value}` : entrySelectedRiderIds[index] !== null ? "Unknown rider" : "Empty"}</span>
                    </button>
                    {entrySelectedRiderIds[index] !== null && (
                      <button type="button" className="small-button" aria-label={`Remove rider from position ${index + 1}`}
                        title={`Remove rider from position ${index + 1}`}
                        disabled={isLoadingEntry || isSavingEntry} onClick={() => removeRiderFromEntry(index)}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                          <path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7" />
                        </svg>
                      </button>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          </div>

          <section className="list-card entry-section">
            <h3>Predictions draft</h3>
            <p className="panel__subtitle">Choose a classification and place, then add or replace a rider. Fill earlier places before saving.</p>
            <div className="entry-form-grid">
              <div className="prediction-classifications">
                {PREDICTION_CLASSIFICATIONS.map(({ type, label }) => (
                  <section key={type} aria-label={`${label} classification prediction`}>
                    <div className="prediction-classification-header">
                      <h4>{label} classification</h4>
                    </div>
                    <ol className="entry-team-list">
                      {predictionSlots[type].map((riderId, index) => (
                        <li key={`${type}-${index}`}>
                          <button type="button"
                            className={`entry-position-button ${predictionTarget.classification === type && predictionTarget.position === index ? "entry-position-button--active" : ""}`}
                            aria-label={`Select ${label} place ${index + 1}`}
                            aria-pressed={predictionTarget.classification === type && predictionTarget.position === index}
                            disabled={isLoadingEntry || isSavingPredictions || isSavingEntry}
                            onClick={(event) => {
                              predictionRidersTriggerRef.current = event.currentTarget;
                              setPredictionTarget({ classification: type, position: index });
                              setIsPredictionRidersOpen(true);
                            }}>
                            <strong>Place {index + 1}</strong>
                            <span>{riderId === null ? "Empty" : riderById.get(riderId)?.name ?? `Rider ${riderId}`}</span>
                          </button>
                          {riderId !== null && (
                            <button type="button" className="small-button"
                              aria-label={`Remove ${label} place ${index + 1}`}
                              title={`Remove ${label} place ${index + 1}`}
                              disabled={isLoadingEntry || isSavingPredictions || isSavingEntry}
                              onClick={() => removeRiderFromPrediction(type, index)}>
                              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                                <path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7" />
                              </svg>
                            </button>
                          )}
                        </li>
                      ))}
                    </ol>
                  </section>
                ))}
              </div>
              <div className="entry-form-actions">
                <button
                  type="button"
                  className="small-button"
                  disabled={isLoadingEntry || isSavingPredictions || isSavingEntry}
                  onClick={() => {
                    void savePredictionsDraft();
                  }}
                >
                  {isSavingPredictions ? "Saving..." : "Save predictions"}
                </button>
              </div>
            </div>
          </section>

          {!hasSavedPredictions && <p className="entry-constraint">Submit is disabled until you save predictions.</p>}
          {hasUnsavedPredictionChanges && <p className="entry-constraint">Save your prediction changes before submitting.</p>}
          {hasUnsavedTeamChanges && <p className="entry-constraint">Save your team changes before submitting.</p>}
          {hasUnsavedNameChanges && <p className="entry-constraint">Save your name changes before submitting.</p>}

          {entryFeedback !== null && (
            <p className={`message ${entryFeedback.kind === "error" ? "message--error" : "message--info"}`}>{entryFeedback.message}</p>
          )}

          {isPredictionRidersOpen && createPortal(
            <div className="rider-dialog-backdrop" onMouseDown={(event) => {
              if (event.target === event.currentTarget) setIsPredictionRidersOpen(false);
            }}>
              <div
                ref={predictionRidersDialogRef}
                className="rider-dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="prediction-rider-dialog-title"
                aria-describedby="prediction-rider-dialog-context"
                tabIndex={-1}
              >
                <div className="rider-dialog__header">
                  <div>
                    <h2 id="prediction-rider-dialog-title">Choose prediction rider</h2>
                    <p id="prediction-rider-dialog-context" className="panel__subtitle" aria-live="polite">
                      Choosing for {PREDICTION_CLASSIFICATIONS.find(({ type }) => type === predictionTarget.classification)?.label} place {predictionTarget.position + 1}
                      {predictionSlots[predictionTarget.classification][predictionTarget.position] !== null ? " (replace current rider)" : ""}.
                    </p>
                  </div>
                  <button type="button" className="small-button" aria-label="Close prediction rider selection"
                    onClick={() => setIsPredictionRidersOpen(false)}>Close</button>
                </div>
                <label className="rider-filter">
                  <span>Find rider for prediction</span>
                  <input type="search" value={predictionRiderSearchQuery}
                    onChange={(event) => setPredictionRiderSearchQuery(event.target.value)}
                    placeholder="Search name, nationality, rider id, game #, or bib" />
                </label>
                {predictionCandidateRiders.length > 0 ? (
                  <ul className="prediction-picker-list" aria-label="Prediction rider choices">
                    {predictionCandidateRiders.map((rider) => {
                      const alreadySelected = predictionSlots[predictionTarget.classification].includes(rider.riderId);
                      return (
                        <li key={`prediction-picker-${rider.riderId}`}>
                          <span>#{rider.riderId} {rider.name} ({rider.nationality})</span>
                          <button type="button" className={`small-button ${alreadySelected ? "small-button--active" : ""}`}
                            disabled={isLoadingEntry || isSavingPredictions || isSavingEntry || alreadySelected}
                            onClick={() => addRiderToPrediction(rider.riderId)}>
                            {alreadySelected ? "Selected" : predictionSlots[predictionTarget.classification][predictionTarget.position] !== null ? "Replace" : "Add"}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="empty-state">No riders match the prediction search.</p>
                )}
              </div>
            </div>,
            document.body
          )}

          {isAvailableRidersOpen && createPortal(
            <div className="rider-dialog-backdrop" onMouseDown={(event) => {
              if (event.target === event.currentTarget) setIsAvailableRidersOpen(false);
            }}>
              <div
                ref={availableRidersDialogRef}
                className="rider-dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="available-rider-dialog-title"
                aria-describedby="available-rider-dialog-context"
                tabIndex={-1}
              >
                <div className="rider-dialog__header">
                  <div>
                    <h2 id="available-rider-dialog-title">Available riders</h2>
                    <p id="available-rider-dialog-context" className="panel__subtitle" aria-live="polite">
                      Choosing for position {entryTargetPosition + 1}{entrySelectedRiderIds[entryTargetPosition] !== null ? " (replace current rider)" : ""}.
                    </p>
                  </div>
                  <button type="button" className="small-button" aria-label="Close available riders"
                    onClick={() => setIsAvailableRidersOpen(false)}>Close</button>
                </div>
                <label className="rider-filter">
                  <span>Search available riders</span>
                  <input type="search" value={entryRiderSearchQuery}
                    onChange={(event) => setEntryRiderSearchQuery(event.target.value)}
                    placeholder="Name, nationality or rider number" />
                </label>
                {availableEntryRiders.length > 0 ? (
                  <div className="table-scroll rider-dialog__table">
                    <table>
                      <thead>
                        <tr><th>Name</th><th>Nationality</th><th>Value</th><th>Action</th></tr>
                      </thead>
                      <tbody>
                        {availableEntryRiders.map((rider) => {
                          const alreadySelected = entrySelectedRiderIds.includes(rider.riderId);
                          return (
                            <tr key={`entry-rider-${rider.riderId}`}>
                              <td>{rider.name}</td>
                              <td>{rider.nationality}</td>
                              <td>{rider.value}</td>
                              <td className="button-cell">
                                <button type="button" className={`small-button ${alreadySelected ? "small-button--active" : ""}`}
                                  disabled={alreadySelected || isLoadingEntry || isSavingEntry}
                                  onClick={() => addRiderToEntry(rider.riderId)}>
                                  {alreadySelected ? "Selected" : entrySelectedRiderIds[entryTargetPosition] !== null ? "Replace" : "Add"}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="empty-state">{riders.length === 0 ? "No riders available for this edition." : "No riders match your search."}</p>
                )}
              </div>
            </div>,
            document.body
          )}
          </fieldset> : <div className="list-card">
            <h3>Saved entry</h3>
            {playerEntry === null ? <p>No saved entry found.</p> : <>
              <p>{playerEntry.status}: {playerEntry.teamName}</p>
              <p>Riders: {playerEntry.riderIds.map(riderName).join(", ")}</p>
              <p>Predicted finishers: {playerEntry.finisherCountPrediction ?? "Not provided"}</p>
            </>}
            <h3>Saved predictions</h3>
            {PREDICTION_CLASSIFICATIONS.map(({ type, label }) => <p key={type}>
              {label}: {predictionSlots[type].filter((id): id is number => id !== null).map(riderName).join(", ") || "None"}
            </p>)}
          </div>}
        </section>
      )}

      {activeView === VIEW_ADMIN && (
        <section className="panel" aria-labelledby="admin-panel-title">
          <div className="panel__header">
            <div>
              <h2 id="admin-panel-title" className="panel__title">Admin Edition Configuration</h2>
              <p className="panel__subtitle">Create editions and update core configuration fields through admin endpoints.</p>
            </div>
            <span className="score-chip">MVP</span>
          </div>

          <section className="list-card admin-card" aria-labelledby={getAdminSectionHeadingId("context")}>
            <div className="panel__header" style={{ marginBottom: 0 }}>
              <div>
                <h3 id={getAdminSectionHeadingId("context")}>Current admin context</h3>
                <p className="panel__subtitle">Settings for the viewed edition. Historical editions are read-only.</p>
              </div>
              <button
                type="button"
                className="small-button"
                disabled={isLoading}
                onClick={() => {
                  void loadCurrentEditionData(VIEW_ADMIN);
                }}
              >
                {isLoading ? "Refreshing..." : "Refresh context"}
              </button>
            </div>

            {adminContext !== null ? (
              <dl className="admin-context-list">
                <div>
                  <dt>Edition</dt>
                  <dd>
                    {adminContext.year} ({adminContext.isActive ? "active" : "historical, read-only"})
                  </dd>
                </div>
                <div>
                  <dt>Current stage</dt>
                  <dd>{adminContext.currentStage}</dd>
                </div>
                <div>
                  <dt>Entry deadline</dt>
                  <dd>{formatDateTimeForDisplay(adminContext.entryDeadline)}</dd>
                </div>
                <div>
                  <dt>Reserve budget</dt>
                  <dd>{adminContext.reserveBudget}</dd>
                </div>
                <div>
                  <dt>Required nationality</dt>
                  <dd>{adminContext.requiredNationality}</dd>
                </div>
                <div>
                  <dt>Double points stages</dt>
                  <dd>
                    {adminContext.doublePointsStages.length > 0 ? adminContext.doublePointsStages.join(", ") : "None"}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="empty-state">Load admin context to inspect the current edition configuration snapshot.</p>
            )}
          </section>

          <div className="admin-grid">
            <section className="list-card admin-card" aria-labelledby={getAdminSectionHeadingId("createEdition")}>
              <h3 id={getAdminSectionHeadingId("createEdition")}>Create edition</h3>
              <p>A later year can be created after the active edition's latest stage 21 result has been calculated and published.</p>
              <div className="admin-form-grid">
                <label className="rider-filter">
                  <span>Edition year</span>
                  <input
                    type="number"
                    min={2020}
                    step={1}
                    value={adminEditionYear}
                    onChange={(event) => {
                      setAdminEditionYear(event.target.value);
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="small-button"
                  disabled={isLoadingAdmin || isLoading || isLoadingPublishedResults}
                  aria-describedby={getAdminFeedbackDescribedBy("createEdition")}
                  onClick={() => {
                    void createEdition();
                  }}
                >
                  {activeAdminAction === "createEdition" ? "Saving..." : "Create edition"}
                </button>
                {renderAdminFeedback("createEdition")}
              </div>
            </section>

            {adminContext?.isActive && <>
            <section className="list-card admin-card" aria-labelledby="admin-section-rider-import">
              <h3 id="admin-section-rider-import">Import riders</h3>
              <p>Upload an .xlsx file with columns gameRiderNumber, name, value, nationality in that order. The first row must contain these column names.</p>
              <label className="rider-filter">
                <span>Rider workbook</span>
                <input type="file" accept=".xlsx" disabled={isLoadingAdmin}
                  onChange={(event) => setAdminRiderFile(event.target.files?.[0] ?? null)} />
              </label>
              <button type="button" className="small-button" disabled={isLoadingAdmin || adminRiderFile === null}
                onClick={() => { void importRiders(); }}>
                {activeAdminAction === "riderImport" ? "Importing..." : "Import riders"}
              </button>
              {renderAdminFeedback("riderImport")}
            </section>
            <section className="list-card admin-card" aria-labelledby={getAdminSectionHeadingId("entryDeadline")}>
              <div className="admin-card__header">
                <h3 id={getAdminSectionHeadingId("entryDeadline")}>Entry deadline</h3>
                <div className="admin-card__actions">
                  {isEntryDeadlineDirty && <span className="active-chip">Changed</span>}
                  {isEntryDeadlineDirty && (
                    <button
                      type="button"
                      className="small-button"
                      onClick={() => {
                        setAdminEntryDeadline(adminContextEntryDeadline);
                      }}
                    >
                      Reset deadline
                    </button>
                  )}
                </div>
              </div>
              <div className="admin-form-grid">
                <label className="rider-filter">
                  <span>Deadline (local)</span>
                  <input
                    type="datetime-local"
                    value={adminEntryDeadline}
                    onChange={(event) => {
                      setAdminEntryDeadline(event.target.value);
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="small-button"
                  disabled={isLoadingAdmin || !canSaveEntryDeadline}
                  aria-describedby={getAdminSaveDescribedBy("entryDeadline", canSaveEntryDeadline)}
                  onClick={() => {
                    void saveEditionDeadline();
                  }}
                >
                  {activeAdminAction === "entryDeadline" ? "Saving..." : "Save deadline"}
                </button>
                {getSaveHint(canSaveEntryDeadline) !== "" && (
                  <p id={getAdminHintId("entryDeadline")} className="admin-form-hint">
                    {getSaveHint(canSaveEntryDeadline)}
                  </p>
                )}
                {renderAdminFeedback("entryDeadline")}
              </div>
            </section>

            <section className="list-card admin-card" aria-labelledby={getAdminSectionHeadingId("reserveBudget")}>
              <div className="admin-card__header">
                <h3 id={getAdminSectionHeadingId("reserveBudget")}>Reserve budget</h3>
                <div className="admin-card__actions">
                  {isReserveBudgetDirty && <span className="active-chip">Changed</span>}
                  {isReserveBudgetDirty && (
                    <button
                      type="button"
                      className="small-button"
                      onClick={() => {
                        setAdminReserveBudget(adminContextReserveBudget);
                      }}
                    >
                      Reset reserve budget
                    </button>
                  )}
                </div>
              </div>
              <div className="admin-form-grid">
                <label className="rider-filter">
                  <span>Reserve budget</span>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={adminReserveBudget}
                    onChange={(event) => {
                      setAdminReserveBudget(event.target.value);
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="small-button"
                  disabled={isLoadingAdmin || !canSaveReserveBudget}
                  aria-describedby={getAdminSaveDescribedBy("reserveBudget", canSaveReserveBudget)}
                  onClick={() => {
                    void saveReserveBudget();
                  }}
                >
                  {activeAdminAction === "reserveBudget" ? "Saving..." : "Save reserve budget"}
                </button>
                {getSaveHint(canSaveReserveBudget) !== "" && (
                  <p id={getAdminHintId("reserveBudget")} className="admin-form-hint">
                    {getSaveHint(canSaveReserveBudget)}
                  </p>
                )}
                {renderAdminFeedback("reserveBudget")}
              </div>
            </section>

            <section className="list-card admin-card" aria-labelledby={getAdminSectionHeadingId("requiredNationality")}>
              <div className="admin-card__header">
                <h3 id={getAdminSectionHeadingId("requiredNationality")}>Required nationality</h3>
                <div className="admin-card__actions">
                  {isRequiredNationalityDirty && <span className="active-chip">Changed</span>}
                  {isRequiredNationalityDirty && (
                    <button
                      type="button"
                      className="small-button"
                      onClick={() => {
                        setAdminRequiredNationality(adminContextRequiredNationality);
                      }}
                    >
                      Reset nationality
                    </button>
                  )}
                </div>
              </div>
              <div className="admin-form-grid">
                <label className="rider-filter">
                  <span>3-letter code</span>
                  <input
                    type="text"
                    maxLength={3}
                    value={adminRequiredNationality}
                    onChange={(event) => {
                      setAdminRequiredNationality(event.target.value.toUpperCase());
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="small-button"
                  disabled={isLoadingAdmin || !canSaveRequiredNationality}
                  aria-describedby={getAdminSaveDescribedBy("requiredNationality", canSaveRequiredNationality)}
                  onClick={() => {
                    void saveRequiredNationality();
                  }}
                >
                  {activeAdminAction === "requiredNationality" ? "Saving..." : "Save required nationality"}
                </button>
                {getSaveHint(canSaveRequiredNationality) !== "" && (
                  <p id={getAdminHintId("requiredNationality")} className="admin-form-hint">
                    {getSaveHint(canSaveRequiredNationality)}
                  </p>
                )}
                {renderAdminFeedback("requiredNationality")}
              </div>
            </section>

            <section className="list-card admin-card" aria-labelledby={getAdminSectionHeadingId("doublePointsStages")}>
              <div className="admin-card__header">
                <h3 id={getAdminSectionHeadingId("doublePointsStages")}>Double points stages</h3>
                <div className="admin-card__actions">
                  {isDoublePointsStagesDirty && <span className="active-chip">Changed</span>}
                  {isDoublePointsStagesDirty && (
                    <button
                      type="button"
                      className="small-button"
                      onClick={() => {
                        setAdminDoublePointsStages(adminContextDoublePointsStages);
                      }}
                    >
                      Reset stages
                    </button>
                  )}
                </div>
              </div>
              <div className="admin-form-grid">
                <label className="rider-filter">
                  <span>Comma-separated stages</span>
                  <input
                    type="text"
                    value={adminDoublePointsStages}
                    onChange={(event) => {
                      setAdminDoublePointsStages(event.target.value);
                    }}
                    placeholder="5,12"
                  />
                </label>
                <button
                  type="button"
                  className="small-button"
                  disabled={isLoadingAdmin || !canSaveDoublePointsStages}
                  aria-describedby={getAdminSaveDescribedBy("doublePointsStages", canSaveDoublePointsStages)}
                  onClick={() => {
                    void saveDoublePointsStages();
                  }}
                >
                  {activeAdminAction === "doublePointsStages" ? "Saving..." : "Save double points stages"}
                </button>
                {getSaveHint(canSaveDoublePointsStages) !== "" && (
                  <p id={getAdminHintId("doublePointsStages")} className="admin-form-hint">
                    {getSaveHint(canSaveDoublePointsStages)}
                  </p>
                )}
                {renderAdminFeedback("doublePointsStages")}
              </div>
            </section>
            </>}
          </div>
        </section>
      )}

      {activeView === VIEW_ADMIN && activeEditionId !== null && adminContext?.isActive && (
        <StageResultAdmin
          editionId={activeEditionId}
          currentStage={adminContext.currentStage}
          riders={riders}
          apiClient={apiClient}
          onStagePublished={(stageNumber) => {
            setAdminContext((previous) => previous === null
              ? previous
              : { ...previous, currentStage: Math.max(previous.currentStage, Math.min(21, stageNumber + 1)) });
            setEditionLabel(formatEditionLabel(adminContext.year, Math.min(21, stageNumber + 1)));
          }}
        />
      )}

      {activeEditionId !== null && adminContext !== null && (activeView === VIEW_STANDINGS || activeView === VIEW_RIDERS) && (
        <section className="panel" aria-label="Published results">
          <h2>Published results</h2>
          <label>Stage number <input type="number" min={1} max={21} value={publishedStageNumber}
            onChange={(event) => setPublishedStageNumber(event.target.value)} /></label>{" "}
          <button type="button" className="small-button" disabled={isLoadingPublishedResults} onClick={() => { void loadPublishedStage(); }}>View stage result</button>{" "}
          <button type="button" className="small-button" disabled={isLoadingPublishedResults} onClick={() => { void loadPublishedFinal(); }}>View final results</button>
          {publishedResultsMessage !== "" && <p role="status">{publishedResultsMessage}</p>}
          {publishedStage !== null && <div>
            <h3>Stage {publishedStage.stageNumber}</h3>
            <p>Finishers: {publishedStage.finishers.map((item) => `${item.place}: bib ${item.raceBibNumber}`).join(", ")}</p>
            <p>Last five: {publishedStage.lastFive.map((item) => `${item.place}: bib ${item.raceBibNumber}`).join(", ")}</p>
            <p>Jerseys: yellow {publishedStage.jerseyLeaders.yellow}, points {publishedStage.jerseyLeaders.points}, mountains {publishedStage.jerseyLeaders.mountains}, white {publishedStage.jerseyLeaders.white}</p>
            <p>Most combative: {publishedStage.mostCombativeRaceBibNumber ?? "None"}; withdrawals: {publishedStage.withdrawals?.join(", ") || "None"}</p>
          </div>}
          {publishedFinal !== null && <div>
            <h3>Final classifications</h3>
            <p>General: {publishedFinal.generalTop5RiderIds.map(riderName).join(", ")}</p>
            <p>Points: {publishedFinal.pointsTop5RiderIds.map(riderName).join(", ")}</p>
            <p>Mountains: {publishedFinal.mountainsTop5RiderIds.map(riderName).join(", ")}</p>
            <p>Finishers: {publishedFinal.finisherCount}</p>
          </div>}
        </section>
      )}

      {activeView === VIEW_STANDINGS && selectedPlayerDetail !== null && (
        <section className="panel detail-stack">
          <div className="panel__header">
            <div>
              <h2 className="panel__title">Player Detail: {selectedPlayerDetail.player.playerName}</h2>
              <p className="panel__subtitle">
                Team {selectedPlayerDetail.player.teamName} • Total points {selectedPlayerDetail.player.totalPoints}
              </p>
            </div>
            <div className="panel__chips">
              {hasActiveDetailStageFilter && <span className="active-chip">Stage filter active</span>}
              <span className="score-chip">Stage history</span>
            </div>
          </div>

          {publicSubmission !== null && <section className="list-card" aria-label="Accepted entry">
            <h3>Accepted team and predictions</h3>
            <p>Team: {publicSubmission.entry.teamName}</p>
            <p>Riders: {publicSubmission.entry.riderIds.map(riderName).join(", ")}</p>
            <p>Predicted finishers: {publicSubmission.entry.finisherCountPrediction ?? "Not provided"}</p>
            {publicSubmission.predictions.predictions.map((prediction) => (
              <p key={prediction.classification}>{prediction.classification}: {prediction.riderIds.map(riderName).join(", ")}</p>
            ))}
          </section>}
          {publicSubmissionMessage !== "" && <p>{publicSubmissionMessage}</p>}

          {detailStageFilterOptions.length > 0 && (
            <div className="detail-toolbar">
              <span className="detail-toolbar__label">Filter stages</span>
              <div className="detail-toolbar__actions">
                <button
                  type="button"
                  className={`small-button ${detailStageFilter === ALL_STAGES_FILTER ? "small-button--active" : ""}`}
                  onClick={() => {
                    setDetailStageFilter(ALL_STAGES_FILTER);
                  }}
                  aria-pressed={detailStageFilter === ALL_STAGES_FILTER}
                >
                  All
                </button>
                {detailStageFilterOptions.map((stage) => (
                  <button
                    type="button"
                    className={`small-button ${detailStageFilter === stage ? "small-button--active" : ""}`}
                    onClick={() => {
                      setDetailStageFilter(stage);
                    }}
                    key={stage}
                    aria-pressed={detailStageFilter === stage}
                  >
                    Stage {stage}
                  </button>
                ))}
                {hasActiveDetailStageFilter && (
                  <button
                    type="button"
                    className="small-button"
                    onClick={() => {
                      setDetailStageFilter(ALL_STAGES_FILTER);
                    }}
                  >
                    Clear stage filter
                  </button>
                )}
              </div>
            </div>
          )}

          {filteredStageHistory.length > 0 ? (
            <div className="detail-stack">
              {filteredStageHistory.map((item) => (
                <article className="stage-card" key={item.stage}>
                  <div className="stage-card__summary">
                    <div className="panel__header" style={{ marginBottom: 0 }}>
                      <div>
                        <h3 className="panel__title">Stage {item.stage}</h3>
                        <p className="panel__subtitle">
                          Stage points {item.stagePoints} • total points {item.totalPoints}
                        </p>
                      </div>
                    </div>

                    <div className="metric-grid">
                      <div className="metric">
                        <span className="metric__label">Substitutions</span>
                        <span className="metric__value">{item.substitutions.length}</span>
                      </div>
                      <div className="metric">
                        <span className="metric__label">Rider scores</span>
                        <span className="metric__value">{item.riderScores.length}</span>
                      </div>
                    </div>
                  </div>

                  <div className="subgrid">
                    <div className="list-card">
                      <h4>Substitutions</h4>
                      {item.substitutions.length > 0 ? (
                        <div className="table-scroll">
                          <table>
                            <thead>
                              <tr>
                                <th>Position</th>
                                <th>Effective Stage</th>
                                <th>Replaced Rider</th>
                                <th>Substitute Rider</th>
                              </tr>
                            </thead>
                            <tbody>
                              {item.substitutions.map((substitution) => (
                                <tr key={`${item.stage}-${substitution.position}-${substitution.effectiveStage}`}>
                                  <td>{substitution.position}</td>
                                  <td>{substitution.effectiveStage}</td>
                                  <td>
                                    {substitution.replacedRider.riderName} (bib {substitution.replacedRider.raceBibNumber})
                                  </td>
                                  <td>
                                    {substitution.substituteRider.riderName} (bib {substitution.substituteRider.raceBibNumber})
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <p className="empty-state">No substitutions recorded for this stage.</p>
                      )}
                    </div>

                    <div className="list-card">
                      <h4>Rider scores</h4>
                      {item.riderScores.length > 0 ? (
                        <div className="table-scroll">
                          <table>
                            <thead>
                              <tr>
                                <th>Position</th>
                                <th>Rider</th>
                                <th>Substitute</th>
                                <th>Points</th>
                                <th>Score contributions</th>
                                <th>Rider detail</th>
                              </tr>
                            </thead>
                            <tbody>
                              {item.riderScores.map((riderScore) => {
                                const visibleScoreItems = getVisibleScoreContributions(riderScore.scoreItems);
                                const hiddenScoreItemCount = getHiddenScoreContributionCount(riderScore.scoreItems);

                                return (
                                  <tr key={`${item.stage}-${riderScore.position}-${riderScore.rider.riderId}`}>
                                    <td>{riderScore.position}</td>
                                    <td>
                                      {riderScore.rider.riderName} (bib {riderScore.rider.raceBibNumber})
                                    </td>
                                    <td>{riderScore.substitute ? "Yes" : "No"}</td>
                                    <td>{riderScore.points}</td>
                                    <td>
                                      {visibleScoreItems.length > 0 ? (
                                        <ul className="detail-inline-list">
                                          {visibleScoreItems.map((scoreItem, index) => (
                                            <li key={`${item.stage}-${riderScore.position}-${scoreItem.ruleCode}-${index}`}>
                                              {formatScoreContribution(scoreItem)}
                                            </li>
                                          ))}
                                          {hiddenScoreItemCount > 0 && (
                                            <li>
                                              <span className="muted">and {hiddenScoreItemCount} more contribution{hiddenScoreItemCount === 1 ? "" : "s"}</span>
                                            </li>
                                          )}
                                        </ul>
                                      ) : (
                                        <span className="muted">No score contributions recorded.</span>
                                      )}
                                    </td>
                                    <td className="button-cell">
                                      <button
                                        type="button"
                                        className="small-button"
                                        onClick={() => {
                                          void openRiderFromPlayerDetail(riderScore.rider.riderId);
                                        }}
                                        disabled={isLoading || isLoadingRiderPreview}
                                      >
                                        Open rider
                                      </button>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <p className="empty-state">No rider scores recorded for this stage.</p>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="empty-state">
              {selectedPlayerDetail.stageHistory.length > 0
                ? "No stage history matches the active filter."
                : "No stage history returned for this player."}
            </p>
          )}
        </section>
      )}
    </main>
  );
}

