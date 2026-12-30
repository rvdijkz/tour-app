package com.rvdijkz.tour.domain.port;

import com.rvdijkz.tour.domain.AppliedSubstitution;
import com.rvdijkz.tour.domain.CalculationStatus;
import com.rvdijkz.tour.domain.FinalResult;
import com.rvdijkz.tour.domain.PredictionScore;
import com.rvdijkz.tour.domain.SavedFinalResult;
import com.rvdijkz.tour.domain.SavedStage;
import com.rvdijkz.tour.domain.ScoreLine;
import com.rvdijkz.tour.domain.StageOutcome;
import com.rvdijkz.tour.domain.StageResult;
import java.time.Instant;
import java.util.List;
import java.util.NavigableMap;
import java.util.Optional;
import java.util.UUID;

/** Keeps the saved input apart from the published outcome, which only changes on publication. */
public interface ResultStore {

    /** Status of every saved stage, by stage number. */
    NavigableMap<Integer, CalculationStatus> findStageStatuses(UUID editionId);

    Optional<SavedStage> findSavedStage(UUID editionId, int stageNumber);

    /** In stage order. */
    List<StageResult> findPublishedStages(UUID editionId);

    void saveStage(UUID editionId, StageResult result, Instant savedAt);

    /** Replaces the published outcome of this stage. */
    void publishStage(UUID editionId, StageResult result, StageOutcome outcome);

    void markStageFailed(UUID editionId, int stageNumber);

    List<ScoreLine> findScores(UUID editionId);

    List<AppliedSubstitution> findSubstitutions(UUID editionId);

    Optional<SavedFinalResult> findSavedFinal(UUID editionId);

    Optional<FinalResult> findPublishedFinal(UUID editionId);

    void saveFinal(UUID editionId, FinalResult result, Instant savedAt);

    void publishFinal(UUID editionId, FinalResult result, List<PredictionScore> scores);

    void markFinalFailed(UUID editionId);

    List<PredictionScore> findPredictionScores(UUID editionId);
}
