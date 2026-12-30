package com.rvdijkz.tour.domain;

import java.util.UUID;

public record ScoreLine(UUID playerId, int stageNumber, int position, UUID riderId, ScoringRule rule, int points) {
}
