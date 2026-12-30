package com.rvdijkz.tour.domain;

import java.util.Comparator;
import java.util.List;

/** The content of an entry. Lists are kept in a fixed order so that two entries can be compared. */
public record EntryData(
    String playerName,
    String teamName,
    Integer predictedFinisherCount,
    List<TeamPick> team,
    List<Prediction> predictions
) {

    public EntryData {
        playerName = normalize(playerName);
        teamName = normalize(teamName);
        team = team.stream().sorted(Comparator.comparingInt(TeamPick::position)).toList();
        predictions = predictions.stream()
            .sorted(Comparator.comparing(Prediction::classification).thenComparingInt(Prediction::place))
            .toList();
    }

    private static String normalize(String text) {
        return text == null || text.isBlank() ? null : text.strip();
    }
}
