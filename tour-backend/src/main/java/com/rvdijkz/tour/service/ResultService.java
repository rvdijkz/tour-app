package com.rvdijkz.tour.service;

import com.rvdijkz.tour.domain.AppliedSubstitution;
import com.rvdijkz.tour.domain.CalculationStatus;
import com.rvdijkz.tour.domain.Edition;
import com.rvdijkz.tour.domain.EntryKind;
import com.rvdijkz.tour.domain.EntryVersion;
import com.rvdijkz.tour.domain.ErrorCode;
import com.rvdijkz.tour.domain.FinalInput;
import com.rvdijkz.tour.domain.FinalResult;
import com.rvdijkz.tour.domain.FinalRules;
import com.rvdijkz.tour.domain.PredictionScore;
import com.rvdijkz.tour.domain.Rider;
import com.rvdijkz.tour.domain.RuleViolationException;
import com.rvdijkz.tour.domain.SavedFinalResult;
import com.rvdijkz.tour.domain.SavedStage;
import com.rvdijkz.tour.domain.ScoreLine;
import com.rvdijkz.tour.domain.StageInput;
import com.rvdijkz.tour.domain.StageOutcome;
import com.rvdijkz.tour.domain.StageResult;
import com.rvdijkz.tour.domain.StageRules;
import com.rvdijkz.tour.domain.StageScoring;
import com.rvdijkz.tour.domain.port.EditionStore;
import com.rvdijkz.tour.domain.port.EntryStore;
import com.rvdijkz.tour.domain.port.ResultStore;
import com.rvdijkz.tour.domain.port.RiderStore;
import java.time.Clock;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.NavigableMap;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Saving and calculating run in separate transactions: when the calculation fails, the input stays
 * saved and everything already published stays as it was (AD-09).
 */
@Service
public class ResultService {

    private static final Logger LOG = LoggerFactory.getLogger(ResultService.class);

    private final EditionStore editions;
    private final RiderStore riders;
    private final EntryStore entries;
    private final ResultStore results;
    private final Clock clock;
    private final TransactionTemplate transaction;

    public ResultService(
        EditionStore editions, RiderStore riders, EntryStore entries, ResultStore results, Clock clock,
        PlatformTransactionManager transactionManager
    ) {
        this.editions = editions;
        this.riders = riders;
        this.entries = entries;
        this.results = results;
        this.clock = clock;
        this.transaction = new TransactionTemplate(transactionManager);
    }

    public List<StageStatusView> listStages(UUID editionId) {
        return transaction.execute(status -> {
            Edition edition = editions.findById(editionId).orElseThrow(ResultService::editionNotFound);
            NavigableMap<Integer, CalculationStatus> statuses = results.findStageStatuses(editionId);
            boolean acceptsResults = isActive(edition) && entryClosed(edition);
            return IntStream.rangeClosed(1, StageRules.FINAL_STAGE)
                .mapToObj(stage -> new StageStatusView(stage, edition.doublePointsStages().contains(stage),
                    acceptsResults && isNextOrLatest(stage, statuses), statuses.get(stage)))
                .toList();
        });
    }

    public StageStatusView getStage(UUID editionId, int stageNumber) {
        return listStages(editionId).get(stageNumber - 1);
    }

    public SavedStage getSavedStage(UUID editionId, int stageNumber) {
        return transaction.execute(status -> results.findSavedStage(editionId, stageNumber)
            .orElseThrow(() -> notFound("No result has been saved for this stage")));
    }

    public StageStatusView saveAndCalculateStage(UUID editionId, int stageNumber, StageInput input) {
        transaction.executeWithoutResult(status -> {
            Edition edition = lockForResults(editionId);
            requireEditable(edition, stageNumber);
            StageResult result = StageRules.toResult(
                stageNumber, input, ridersByBib(editionId), withdrawnBefore(editionId, stageNumber));
            results.saveStage(editionId, result, clock.instant());
        });
        calculateStage(editionId, stageNumber);
        return getStage(editionId, stageNumber);
    }

    public StageStatusView retryStage(UUID editionId, int stageNumber) {
        transaction.executeWithoutResult(status -> {
            Edition edition = lockForResults(editionId);
            if (results.findSavedStage(editionId, stageNumber).isEmpty()) {
                throw notFound("No result has been saved for this stage");
            }
            requireEditable(edition, stageNumber);
        });
        calculateStage(editionId, stageNumber);
        return getStage(editionId, stageNumber);
    }

    public SavedFinalResult getSavedFinal(UUID editionId) {
        return transaction.execute(status -> results.findSavedFinal(editionId)
            .orElseThrow(() -> notFound("No final results have been saved")));
    }

    public SavedFinalResult saveAndCalculateFinal(UUID editionId, FinalInput input) {
        transaction.executeWithoutResult(status -> {
            lockForResults(editionId);
            if (results.findStageStatuses(editionId).get(StageRules.FINAL_STAGE) != CalculationStatus.PUBLISHED) {
                throw new RuleViolationException(ErrorCode.FINAL_STAGE_NOT_PUBLISHED,
                    "Stage 21 must be calculated and published first");
            }
            FinalResult result = FinalRules.toResult(input, ridersByBib(editionId),
                withdrawnBefore(editionId, StageRules.FINAL_STAGE + 1));
            results.saveFinal(editionId, result, clock.instant());
        });
        publishOrMarkFailed(
            () -> publishFinal(editionId),
            () -> results.markFinalFailed(editionId),
            "Calculating the final results of edition " + editionId + " failed");
        return getSavedFinal(editionId);
    }

    private void calculateStage(UUID editionId, int stageNumber) {
        publishOrMarkFailed(
            () -> publishStage(editionId, stageNumber),
            () -> results.markStageFailed(editionId, stageNumber),
            "Calculating stage " + stageNumber + " of edition " + editionId + " failed");
    }

    private void publishOrMarkFailed(Runnable publish, Runnable markFailed, String failure) {
        try {
            transaction.executeWithoutResult(status -> publish.run());
        } catch (RuntimeException exception) {
            LOG.error(failure, exception);
            transaction.executeWithoutResult(status -> markFailed.run());
        }
    }

    private void publishStage(UUID editionId, int stageNumber) {
        Edition edition = editions.findByIdForUpdate(editionId).orElseThrow(ResultService::editionNotFound);
        StageResult saved = results.findSavedStage(editionId, stageNumber).orElseThrow().result();
        List<StageResult> stages = new ArrayList<>(results.findPublishedStages(editionId).stream()
            .filter(stage -> stage.stageNumber() < stageNumber)
            .toList());
        stages.add(saved);

        List<ScoreLine> scores = new ArrayList<>();
        List<AppliedSubstitution> substitutions = new ArrayList<>();
        for (EntryVersion entry : entries.findAll(editionId, EntryKind.SUBMITTED)) {
            StageOutcome outcome = StageScoring.score(
                entry.playerId(), entry.data().team(), stages, edition.doublePointsStages());
            scores.addAll(outcome.scores());
            substitutions.addAll(outcome.substitutions());
        }
        results.publishStage(editionId, saved, new StageOutcome(scores, substitutions));
    }

    private void publishFinal(UUID editionId) {
        editions.findByIdForUpdate(editionId).orElseThrow(ResultService::editionNotFound);
        FinalResult result = results.findSavedFinal(editionId).orElseThrow().result();
        List<PredictionScore> scores = entries.findAll(editionId, EntryKind.SUBMITTED).stream()
            .flatMap(entry -> FinalRules.score(entry.playerId(), entry.data().predictions(), result).stream())
            .toList();
        results.publishFinal(editionId, result, scores);
    }

    private Edition lockForResults(UUID editionId) {
        Edition edition = editions.findByIdForUpdate(editionId).orElseThrow(ResultService::editionNotFound);
        if (!isActive(edition)) {
            throw new RuleViolationException(ErrorCode.EDITION_READ_ONLY, "Historical editions cannot be changed");
        }
        return edition;
    }

    private void requireEditable(Edition edition, int stageNumber) {
        // Otherwise entries could still change after they have been scored
        if (!entryClosed(edition)) {
            throw new RuleViolationException(ErrorCode.STAGE_LOCKED,
                "Stage results can be entered once the entry deadline has passed");
        }
        if (!isNextOrLatest(stageNumber, results.findStageStatuses(edition.id()))) {
            throw new RuleViolationException(ErrorCode.STAGE_LOCKED,
                "Only the latest stage can be corrected, and it must be published before the next one is entered");
        }
    }

    private static boolean isNextOrLatest(int stageNumber, NavigableMap<Integer, CalculationStatus> statuses) {
        if (statuses.isEmpty()) {
            return stageNumber == 1;
        }
        int latest = statuses.lastKey();
        return stageNumber == latest
            || stageNumber == latest + 1 && statuses.get(latest) == CalculationStatus.PUBLISHED;
    }

    private boolean entryClosed(Edition edition) {
        return edition.entryDeadline() != null && !edition.entryOpen(clock.instant());
    }

    private boolean isActive(Edition edition) {
        return editions.findLatest().map(latest -> latest.id().equals(edition.id())).orElse(false);
    }

    private Map<Integer, Rider> ridersByBib(UUID editionId) {
        return riders.findByEdition(editionId).stream()
            .collect(Collectors.toMap(Rider::raceBibNumber, Function.identity()));
    }

    private Set<UUID> withdrawnBefore(UUID editionId, int stageNumber) {
        return results.findPublishedStages(editionId).stream()
            .filter(stage -> stage.stageNumber() < stageNumber)
            .flatMap(stage -> stage.withdrawals().stream())
            .collect(Collectors.toSet());
    }

    private static RuleViolationException editionNotFound() {
        return notFound("Edition not found");
    }

    private static RuleViolationException notFound(String message) {
        return new RuleViolationException(ErrorCode.NOT_FOUND, message);
    }
}
