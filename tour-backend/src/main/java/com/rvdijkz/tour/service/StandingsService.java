package com.rvdijkz.tour.service;

import com.rvdijkz.tour.domain.AppliedSubstitution;
import com.rvdijkz.tour.domain.EntryKind;
import com.rvdijkz.tour.domain.ErrorCode;
import com.rvdijkz.tour.domain.FinalResult;
import com.rvdijkz.tour.domain.PredictionScore;
import com.rvdijkz.tour.domain.Ranking;
import com.rvdijkz.tour.domain.RuleViolationException;
import com.rvdijkz.tour.domain.ScoreLine;
import com.rvdijkz.tour.domain.StageResult;
import com.rvdijkz.tour.domain.port.EditionStore;
import com.rvdijkz.tour.domain.port.EntryStore;
import com.rvdijkz.tour.domain.port.ResultStore;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/** Reads published outcomes only. The isolation level prevents mixing two publications in one answer. */
@Service
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public class StandingsService {

    /** @param throughStage null while nothing has been published */
    public record Standings(Integer throughStage, boolean finalStandings, List<Ranking.Row> rows) {
    }

    public record StageScore(
        int stageNumber, int points, int cumulativePoints,
        List<ScoreLine> scores, List<AppliedSubstitution> substitutions
    ) {
    }

    /** @param rank null while nothing has been published */
    public record PlayerScore(
        int totalPoints, Integer rank, List<StageScore> stages, List<PredictionScore> predictions
    ) {
    }

    private final EditionStore editions;
    private final EntryStore entries;
    private final ResultStore results;

    public StandingsService(EditionStore editions, EntryStore entries, ResultStore results) {
        this.editions = editions;
        this.entries = entries;
        this.results = results;
    }

    public Standings getStandings(UUID editionId) {
        requireEdition(editionId);
        List<StageResult> stages = results.findPublishedStages(editionId);
        if (stages.isEmpty()) {
            return new Standings(null, false, List.of());
        }
        Map<UUID, Integer> points = new HashMap<>();
        results.findScores(editionId).forEach(line -> points.merge(line.playerId(), line.points(), Integer::sum));
        results.findPredictionScores(editionId)
            .forEach(score -> points.merge(score.playerId(), score.points(), Integer::sum));
        Integer finisherCount = results.findPublishedFinal(editionId).map(FinalResult::finisherCount).orElse(null);
        return new Standings(stages.getLast().stageNumber(), finisherCount != null,
            Ranking.rank(entries.findAll(editionId, EntryKind.SUBMITTED), points, finisherCount));
    }

    public PlayerScore getPlayerScore(UUID editionId, UUID playerId) {
        Ranking.Row row = getStandings(editionId).rows().stream()
            .filter(candidate -> candidate.entry().playerId().equals(playerId))
            .findFirst()
            .orElse(null);
        if (row == null) {
            return new PlayerScore(0, null, List.of(), List.of());
        }
        List<ScoreLine> scores = results.findScores(editionId).stream()
            .filter(line -> line.playerId().equals(playerId))
            .toList();
        List<AppliedSubstitution> substitutions = results.findSubstitutions(editionId).stream()
            .filter(substitution -> substitution.playerId().equals(playerId))
            .toList();
        List<PredictionScore> predictions = results.findPredictionScores(editionId).stream()
            .filter(score -> score.playerId().equals(playerId))
            .toList();
        List<StageScore> stages = new ArrayList<>();
        int cumulative = 0;
        for (StageResult stage : results.findPublishedStages(editionId)) {
            int number = stage.stageNumber();
            List<ScoreLine> stageScores = scores.stream().filter(line -> line.stageNumber() == number).toList();
            int points = stageScores.stream().mapToInt(ScoreLine::points).sum();
            cumulative += points;
            stages.add(new StageScore(number, points, cumulative, stageScores,
                substitutions.stream().filter(substitution -> substitution.stageNumber() == number).toList()));
        }
        return new PlayerScore(row.points(), row.rank(), stages, predictions);
    }

    public List<StageResult> listPublishedStages(UUID editionId) {
        requireEdition(editionId);
        return results.findPublishedStages(editionId);
    }

    public FinalResult getPublishedFinal(UUID editionId) {
        return results.findPublishedFinal(editionId).orElseThrow(() ->
            new RuleViolationException(ErrorCode.NOT_FOUND, "No final results have been published"));
    }

    private void requireEdition(UUID editionId) {
        if (editions.findById(editionId).isEmpty()) {
            throw new RuleViolationException(ErrorCode.NOT_FOUND, "Edition not found");
        }
    }
}
