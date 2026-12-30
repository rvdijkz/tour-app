package com.rvdijkz.tour.domain;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class RankingTests {

    private static final EntryVersion A = entry("A", 153);
    private static final EntryVersion B = entry("B", 150);
    private static final EntryVersion C = entry("C", 152);
    private static final EntryVersion D = entry("D", 151);
    private static final Map<UUID, Integer> POINTS =
        Map.of(A.playerId(), 10, B.playerId(), 10, C.playerId(), 10, D.playerId(), -3);

    @Test
    void intermediateTiesShareARank() {
        assertThat(ranks(null)).containsExactly("1 A", "1 B", "1 C", "4 D");
    }

    @Test
    void finalTiesAreBrokenByPredictionDistance() {
        // B and C are both one off, A is two off; D's perfect prediction does not beat more points
        assertThat(ranks(151)).containsExactly("1 B", "1 C", "3 A", "4 D");
    }

    private static List<String> ranks(Integer finisherCount) {
        return Ranking.rank(List.of(D, C, B, A), POINTS, finisherCount).stream()
            .map(row -> row.rank() + " " + row.entry().data().teamName())
            .toList();
    }

    private static EntryVersion entry(String teamName, int predictedFinishers) {
        return new EntryVersion(UUID.randomUUID(), UUID.randomUUID(), EntryKind.SUBMITTED,
            new EntryData("Name", teamName, predictedFinishers, List.of(), List.of()), Instant.EPOCH);
    }
}
