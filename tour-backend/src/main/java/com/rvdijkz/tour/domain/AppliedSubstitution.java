package com.rvdijkz.tour.domain;

import java.util.UUID;

/** The replacement scores from the stage after {@code stageNumber} (GR-14). */
public record AppliedSubstitution(
    UUID playerId, int stageNumber, int position, UUID withdrawnRiderId, UUID replacementRiderId
) {

    public int scoresFromStage() {
        return stageNumber + 1;
    }
}
