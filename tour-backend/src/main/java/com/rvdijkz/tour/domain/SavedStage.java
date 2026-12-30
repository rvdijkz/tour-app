package com.rvdijkz.tour.domain;

import java.time.Instant;

public record SavedStage(StageResult result, CalculationStatus status, Instant savedAt) {
}
