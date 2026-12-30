package com.rvdijkz.tour.repository;

import com.rvdijkz.tour.domain.AppliedSubstitution;
import com.rvdijkz.tour.domain.CalculationStatus;
import com.rvdijkz.tour.domain.Classification;
import com.rvdijkz.tour.domain.FinalResult;
import com.rvdijkz.tour.domain.Prediction;
import com.rvdijkz.tour.domain.PredictionScore;
import com.rvdijkz.tour.domain.SavedFinalResult;
import com.rvdijkz.tour.domain.SavedStage;
import com.rvdijkz.tour.domain.ScoreLine;
import com.rvdijkz.tour.domain.ScoringRule;
import com.rvdijkz.tour.domain.StageOutcome;
import com.rvdijkz.tour.domain.StageResult;
import com.rvdijkz.tour.domain.port.ResultStore;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.NavigableMap;
import java.util.Optional;
import java.util.TreeMap;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
class JdbcResultStore implements ResultStore {

    private enum InputVersion { SAVED, PUBLISHED }

    private enum Category {
        FINISHER, LAST_FINISHER, YELLOW_JERSEY, GREEN_JERSEY, POLKA_DOT_JERSEY, WHITE_JERSEY,
        MOST_COMBATIVE, WITHDRAWAL
    }

    private record SavedAt(CalculationStatus status, Instant instant) {
    }

    private final JdbcTemplate jdbc;

    JdbcResultStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public NavigableMap<Integer, CalculationStatus> findStageStatuses(UUID editionId) {
        NavigableMap<Integer, CalculationStatus> statuses = new TreeMap<>();
        jdbc.query("SELECT stage_number, status FROM stage_result WHERE edition_id = ?",
            row -> {
                statuses.put(row.getInt("stage_number"), CalculationStatus.valueOf(row.getString("status")));
            }, editionId);
        return statuses;
    }

    @Override
    public Optional<SavedStage> findSavedStage(UUID editionId, int stageNumber) {
        return jdbc.query("SELECT status, saved_at FROM stage_result WHERE edition_id = ? AND stage_number = ?",
                (row, number) -> new SavedAt(CalculationStatus.valueOf(row.getString("status")),
                    row.getTimestamp("saved_at").toInstant()),
                editionId, stageNumber)
            .stream()
            .findFirst()
            .map(saved -> new SavedStage(
                findStages(editionId, InputVersion.SAVED).get(stageNumber), saved.status(), saved.instant()));
    }

    @Override
    public List<StageResult> findPublishedStages(UUID editionId) {
        return List.copyOf(findStages(editionId, InputVersion.PUBLISHED).values());
    }

    @Override
    public void saveStage(UUID editionId, StageResult result, Instant savedAt) {
        Timestamp timestamp = Timestamp.from(savedAt);
        String pending = CalculationStatus.PENDING.name();
        int updated = jdbc.update(
            "UPDATE stage_result SET status = ?, saved_at = ? WHERE edition_id = ? AND stage_number = ?",
            pending, timestamp, editionId, result.stageNumber());
        if (updated == 0) {
            jdbc.update("INSERT INTO stage_result (status, saved_at, edition_id, stage_number) VALUES (?, ?, ?, ?)",
                pending, timestamp, editionId, result.stageNumber());
        }
        replaceStageRiders(editionId, result, InputVersion.SAVED);
    }

    @Override
    public void publishStage(UUID editionId, StageResult result, StageOutcome outcome) {
        int stage = result.stageNumber();
        jdbc.update("DELETE FROM score_line WHERE edition_id = ? AND stage_number = ?", editionId, stage);
        jdbc.update("DELETE FROM applied_substitution WHERE edition_id = ? AND stage_number = ?", editionId, stage);
        jdbc.batchUpdate("INSERT INTO score_line"
                + " (edition_id, stage_number, player_id, team_position, scoring_rule, rider_id, points)"
                + " VALUES (?, ?, ?, ?, ?, ?, ?)",
            outcome.scores().stream()
                .map(line -> new Object[] {editionId, stage, line.playerId(), line.position(),
                    line.rule().name(), line.riderId(), line.points()})
                .toList());
        jdbc.batchUpdate("INSERT INTO applied_substitution"
                + " (edition_id, stage_number, player_id, team_position, withdrawn_rider_id, replacement_rider_id)"
                + " VALUES (?, ?, ?, ?, ?, ?)",
            outcome.substitutions().stream()
                .map(substitution -> new Object[] {editionId, stage, substitution.playerId(),
                    substitution.position(), substitution.withdrawnRiderId(), substitution.replacementRiderId()})
                .toList());
        replaceStageRiders(editionId, result, InputVersion.PUBLISHED);
        jdbc.update("UPDATE stage_result SET status = ? WHERE edition_id = ? AND stage_number = ?",
            CalculationStatus.PUBLISHED.name(), editionId, stage);
    }

    @Override
    public void markStageFailed(UUID editionId, int stageNumber) {
        jdbc.update("UPDATE stage_result SET status = ? WHERE edition_id = ? AND stage_number = ? AND status = ?",
            CalculationStatus.FAILED.name(), editionId, stageNumber, CalculationStatus.PENDING.name());
    }

    @Override
    public List<ScoreLine> findScores(UUID editionId) {
        return jdbc.query("SELECT * FROM score_line WHERE edition_id = ?"
                + " ORDER BY stage_number, team_position, scoring_rule",
            (row, number) -> new ScoreLine(row.getObject("player_id", UUID.class), row.getInt("stage_number"),
                row.getInt("team_position"), row.getObject("rider_id", UUID.class),
                ScoringRule.valueOf(row.getString("scoring_rule")), row.getInt("points")),
            editionId);
    }

    @Override
    public List<AppliedSubstitution> findSubstitutions(UUID editionId) {
        return jdbc.query("SELECT * FROM applied_substitution WHERE edition_id = ?"
                + " ORDER BY stage_number, team_position",
            (row, number) -> new AppliedSubstitution(row.getObject("player_id", UUID.class),
                row.getInt("stage_number"), row.getInt("team_position"),
                row.getObject("withdrawn_rider_id", UUID.class),
                row.getObject("replacement_rider_id", UUID.class)),
            editionId);
    }

    @Override
    public Optional<SavedFinalResult> findSavedFinal(UUID editionId) {
        return jdbc.query("SELECT status, saved_at, finisher_count FROM final_result WHERE edition_id = ?",
                (row, number) -> new SavedFinalResult(
                    new FinalResult(Map.of(), row.getInt("finisher_count")),
                    CalculationStatus.valueOf(row.getString("status")),
                    row.getTimestamp("saved_at").toInstant()),
                editionId)
            .stream()
            .findFirst()
            .map(saved -> new SavedFinalResult(
                new FinalResult(findTopFives(editionId, InputVersion.SAVED), saved.result().finisherCount()),
                saved.status(), saved.savedAt()));
    }

    @Override
    public Optional<FinalResult> findPublishedFinal(UUID editionId) {
        return jdbc.query("SELECT published_finisher_count FROM final_result"
                    + " WHERE edition_id = ? AND published_finisher_count IS NOT NULL",
                (row, number) -> row.getInt("published_finisher_count"), editionId)
            .stream()
            .findFirst()
            .map(count -> new FinalResult(findTopFives(editionId, InputVersion.PUBLISHED), count));
    }

    @Override
    public void saveFinal(UUID editionId, FinalResult result, Instant savedAt) {
        Timestamp timestamp = Timestamp.from(savedAt);
        String pending = CalculationStatus.PENDING.name();
        int updated = jdbc.update(
            "UPDATE final_result SET status = ?, saved_at = ?, finisher_count = ? WHERE edition_id = ?",
            pending, timestamp, result.finisherCount(), editionId);
        if (updated == 0) {
            jdbc.update("INSERT INTO final_result (status, saved_at, finisher_count, edition_id) VALUES (?, ?, ?, ?)",
                pending, timestamp, result.finisherCount(), editionId);
        }
        replaceTopFives(editionId, result, InputVersion.SAVED);
    }

    @Override
    public void publishFinal(UUID editionId, FinalResult result, List<PredictionScore> scores) {
        jdbc.update("DELETE FROM prediction_score WHERE edition_id = ?", editionId);
        jdbc.batchUpdate("INSERT INTO prediction_score"
                + " (edition_id, player_id, classification, place, rider_id, base_points, exact_place_bonus)"
                + " VALUES (?, ?, ?, ?, ?, ?, ?)",
            scores.stream()
                .map(score -> new Object[] {editionId, score.playerId(), score.prediction().classification().name(),
                    score.prediction().place(), score.prediction().riderId(), score.basePoints(),
                    score.exactPlaceBonus()})
                .toList());
        replaceTopFives(editionId, result, InputVersion.PUBLISHED);
        jdbc.update("UPDATE final_result SET status = ?, published_finisher_count = ? WHERE edition_id = ?",
            CalculationStatus.PUBLISHED.name(), result.finisherCount(), editionId);
    }

    @Override
    public void markFinalFailed(UUID editionId) {
        jdbc.update("UPDATE final_result SET status = ? WHERE edition_id = ? AND status = ?",
            CalculationStatus.FAILED.name(), editionId, CalculationStatus.PENDING.name());
    }

    @Override
    public List<PredictionScore> findPredictionScores(UUID editionId) {
        return jdbc.query("SELECT * FROM prediction_score WHERE edition_id = ? ORDER BY classification, place",
            (row, number) -> new PredictionScore(row.getObject("player_id", UUID.class),
                new Prediction(Classification.valueOf(row.getString("classification")), row.getInt("place"),
                    row.getObject("rider_id", UUID.class)),
                row.getInt("base_points"), row.getInt("exact_place_bonus")),
            editionId);
    }

    private NavigableMap<Integer, StageResult> findStages(UUID editionId, InputVersion version) {
        NavigableMap<Integer, Map<Category, List<UUID>>> riders = new TreeMap<>();
        jdbc.query("SELECT stage_number, category, rider_id FROM stage_result_rider"
                + " WHERE edition_id = ? AND input_version = ? ORDER BY stage_number, category, place",
            row -> {
                riders.computeIfAbsent(row.getInt("stage_number"), stage -> new EnumMap<>(Category.class))
                    .computeIfAbsent(Category.valueOf(row.getString("category")), category -> new ArrayList<>())
                    .add(row.getObject("rider_id", UUID.class));
            }, editionId, version.name());
        NavigableMap<Integer, StageResult> stages = new TreeMap<>();
        riders.forEach((stage, categories) -> stages.put(stage, new StageResult(
            stage,
            all(categories, Category.FINISHER),
            all(categories, Category.LAST_FINISHER),
            single(categories, Category.YELLOW_JERSEY),
            single(categories, Category.GREEN_JERSEY),
            single(categories, Category.POLKA_DOT_JERSEY),
            single(categories, Category.WHITE_JERSEY),
            single(categories, Category.MOST_COMBATIVE),
            all(categories, Category.WITHDRAWAL))));
        return stages;
    }

    private static List<UUID> all(Map<Category, List<UUID>> categories, Category category) {
        return categories.getOrDefault(category, List.of());
    }

    private static UUID single(Map<Category, List<UUID>> categories, Category category) {
        return all(categories, category).stream().findFirst().orElse(null);
    }

    private void replaceStageRiders(UUID editionId, StageResult result, InputVersion version) {
        jdbc.update("DELETE FROM stage_result_rider WHERE edition_id = ? AND stage_number = ? AND input_version = ?",
            editionId, result.stageNumber(), version.name());
        Map<Category, List<UUID>> riders = new EnumMap<>(Category.class);
        riders.put(Category.FINISHER, result.finishers());
        riders.put(Category.LAST_FINISHER, result.lastFinishers());
        riders.put(Category.YELLOW_JERSEY, List.of(result.yellowJersey()));
        riders.put(Category.GREEN_JERSEY, List.of(result.greenJersey()));
        riders.put(Category.POLKA_DOT_JERSEY, List.of(result.polkaDotJersey()));
        riders.put(Category.WHITE_JERSEY, List.of(result.whiteJersey()));
        if (result.mostCombative() != null) {
            riders.put(Category.MOST_COMBATIVE, List.of(result.mostCombative()));
        }
        riders.put(Category.WITHDRAWAL, result.withdrawals());

        List<Object[]> rows = new ArrayList<>();
        riders.forEach((category, riderIds) -> {
            for (int index = 0; index < riderIds.size(); index++) {
                rows.add(new Object[] {editionId, result.stageNumber(), version.name(), category.name(),
                    index + 1, riderIds.get(index)});
            }
        });
        jdbc.batchUpdate("INSERT INTO stage_result_rider"
            + " (edition_id, stage_number, input_version, category, place, rider_id) VALUES (?, ?, ?, ?, ?, ?)", rows);
    }

    private Map<Classification, List<UUID>> findTopFives(UUID editionId, InputVersion version) {
        Map<Classification, List<UUID>> topFives = new EnumMap<>(Classification.class);
        jdbc.query("SELECT classification, rider_id FROM final_result_rider"
                + " WHERE edition_id = ? AND input_version = ? ORDER BY classification, place",
            row -> {
                topFives.computeIfAbsent(Classification.valueOf(row.getString("classification")),
                    classification -> new ArrayList<>()).add(row.getObject("rider_id", UUID.class));
            }, editionId, version.name());
        return topFives;
    }

    private void replaceTopFives(UUID editionId, FinalResult result, InputVersion version) {
        jdbc.update("DELETE FROM final_result_rider WHERE edition_id = ? AND input_version = ?",
            editionId, version.name());
        List<Object[]> rows = new ArrayList<>();
        result.topFives().forEach((classification, riderIds) -> {
            for (int index = 0; index < riderIds.size(); index++) {
                rows.add(new Object[] {editionId, version.name(), classification.name(), index + 1,
                    riderIds.get(index)});
            }
        });
        jdbc.batchUpdate("INSERT INTO final_result_rider"
            + " (edition_id, input_version, classification, place, rider_id) VALUES (?, ?, ?, ?, ?)", rows);
    }
}
