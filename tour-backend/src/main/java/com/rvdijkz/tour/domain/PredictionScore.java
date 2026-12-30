package com.rvdijkz.tour.domain;

import java.util.UUID;

public record PredictionScore(UUID playerId, Prediction prediction, int basePoints, int exactPlaceBonus) {

    public int points() {
        return basePoints + exactPlaceBonus;
    }
}
