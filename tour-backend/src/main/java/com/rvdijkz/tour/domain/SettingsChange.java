package com.rvdijkz.tour.domain;

import java.time.Instant;
import java.util.Set;

/** A null component means "leave unchanged". */
public record SettingsChange(
    Instant entryDeadline,
    Integer reserveBudget,
    String position11Nationality,
    Set<Integer> doublePointsStages
) {
}
