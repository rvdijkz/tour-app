package com.rvdijkz.tour.repository;

import com.rvdijkz.tour.domain.port.EditionProgress;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
class JdbcEditionProgress implements EditionProgress {

    private static final String SAVED_TEAM = "SELECT COUNT(*) FROM edition WHERE id = ? AND team_saved";
    private static final String SAVED_PREDICTION = "SELECT COUNT(*) FROM edition WHERE id = ? AND prediction_saved";
    private static final String SAVED_STAGE = "SELECT COUNT(*) FROM stage_result WHERE edition_id = ?";
    private static final String PUBLISHED_STAGE = SAVED_STAGE + " AND stage_number = ? AND status = 'PUBLISHED'";

    private final JdbcTemplate jdbcTemplate;

    JdbcEditionProgress(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Override
    public void markTeamSaved(UUID editionId) {
        jdbcTemplate.update("UPDATE edition SET team_saved = TRUE WHERE id = ?", editionId);
    }

    @Override
    public void markPredictionSaved(UUID editionId) {
        jdbcTemplate.update("UPDATE edition SET prediction_saved = TRUE WHERE id = ?", editionId);
    }

    @Override
    public boolean hasSavedTeam(UUID editionId) {
        return exists(SAVED_TEAM, editionId);
    }

    @Override
    public boolean hasSavedPrediction(UUID editionId) {
        return exists(SAVED_PREDICTION, editionId);
    }

    @Override
    public boolean hasSavedStage(UUID editionId) {
        return exists(SAVED_STAGE, editionId);
    }

    @Override
    public boolean isStagePublished(UUID editionId, int stageNumber) {
        return exists(PUBLISHED_STAGE, editionId, stageNumber);
    }

    private boolean exists(String countQuery, Object... arguments) {
        Integer count = jdbcTemplate.queryForObject(countQuery, Integer.class, arguments);
        return count != null && count > 0;
    }
}
