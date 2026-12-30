package com.rvdijkz.tour.domain;

import java.util.List;
import java.util.UUID;

/**
 * Validated stage input. It refers to riders by ID, so later bib number changes do not affect it.
 *
 * @param finishers     places 1 to 20, in order
 * @param lastFinishers the last five, starting with the very last rider
 * @param mostCombative null when not awarded
 */
public record StageResult(
    int stageNumber,
    List<UUID> finishers,
    List<UUID> lastFinishers,
    UUID yellowJersey,
    UUID greenJersey,
    UUID polkaDotJersey,
    UUID whiteJersey,
    UUID mostCombative,
    List<UUID> withdrawals
) {
}
