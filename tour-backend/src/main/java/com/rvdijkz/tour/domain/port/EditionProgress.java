package com.rvdijkz.tour.domain.port;

import java.util.UUID;

public interface EditionProgress {

    /** Permanent: clearing a team later does not release the locks (AD-19, AD-23). */
    void markTeamSaved(UUID editionId);

    void markPredictionSaved(UUID editionId);

    boolean hasSavedTeam(UUID editionId);

    boolean hasSavedPrediction(UUID editionId);

    boolean hasSavedStage(UUID editionId);

    boolean isStagePublished(UUID editionId, int stageNumber);
}
