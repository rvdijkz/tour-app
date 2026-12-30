package com.rvdijkz.tour.domain;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class Ranking {

    public record Row(int rank, EntryVersion entry, int points) {
    }

    private Ranking() {
    }

    /**
     * @param finisherCount the actual count, or null for intermediate standings, where the finisher
     *                      prediction does not break ties (SC-12, SC-13)
     */
    public static List<Row> rank(List<EntryVersion> entries, Map<UUID, Integer> points, Integer finisherCount) {
        Comparator<EntryVersion> order = Comparator.comparing(
            entry -> points.getOrDefault(entry.playerId(), 0), Comparator.reverseOrder());
        if (finisherCount != null) {
            order = order.thenComparingInt(
                entry -> Math.abs(entry.data().predictedFinisherCount() - finisherCount));
        }
        List<EntryVersion> sorted = entries.stream()
            .sorted(order.thenComparing(entry -> entry.data().teamName(), String.CASE_INSENSITIVE_ORDER))
            .toList();
        List<Row> rows = new ArrayList<>();
        for (int index = 0; index < sorted.size(); index++) {
            EntryVersion entry = sorted.get(index);
            boolean tied = index > 0 && order.compare(sorted.get(index - 1), entry) == 0;
            int rank = tied ? rows.get(index - 1).rank() : index + 1;
            rows.add(new Row(rank, entry, points.getOrDefault(entry.playerId(), 0)));
        }
        return rows;
    }
}
