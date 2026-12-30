package com.rvdijkz.tour.domain;

import java.time.Instant;

public record SavedFinalResult(FinalResult result, CalculationStatus status, Instant savedAt) {
}
