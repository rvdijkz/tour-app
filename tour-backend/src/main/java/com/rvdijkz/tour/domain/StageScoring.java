package com.rvdijkz.tour.domain;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Scores one team. The race is replayed from stage 1 to know who is in the team, so calculating
 * the same input again always gives the same outcome (AD-28).
 */
public final class StageScoring {

    private static final int[] PLACING_POINTS = {12, 10, 8, 7, 6, 5, 4, 3, 2, 1};
    private static final int LAST_STANDARD_POSITION = 10;
    private static final int NATIONALITY_POSITION = 11;
    private static final int RESERVE_1 = 12;
    private static final int RESERVE_2 = 13;
    private static final int KLUNS = 14;
    private static final int NATIONALITY_LAST_REGULAR_PLACE = 8;
    private static final int NATIONALITY_LOW_PLACE_POINTS = 3;
    private static final int POSITION_BONUS = 2;
    private static final int WITHDRAWAL_POINTS = -2;
    private static final int YELLOW_POINTS = 3;
    private static final int OTHER_JERSEY_POINTS = 1;
    private static final int MOST_COMBATIVE_POINTS = 5;
    private static final int KLUNS_WINNER_POINTS = -15;
    private static final int KLUNS_TOP_10_POINTS = -10;
    private static final int KLUNS_TOP_20_POINTS = -5;
    private static final int KLUNS_LAST_POINTS = 5;
    private static final int KLUNS_NEARLY_LAST_POINTS = 2;
    private static final int KLUNS_WITHDRAWAL_POINTS = 5;

    private final UUID playerId;
    private final Set<Integer> doublePointsStages;
    /** Riders in positions 1-11 and 14; an empty position has no entry. */
    private final Map<Integer, UUID> active = new HashMap<>();
    private final Deque<UUID> reserves = new ArrayDeque<>();
    private List<ScoreLine> scores = new ArrayList<>();
    private List<AppliedSubstitution> substitutions = new ArrayList<>();

    private StageScoring(UUID playerId, List<TeamPick> team, Set<Integer> doublePointsStages) {
        this.playerId = playerId;
        this.doublePointsStages = doublePointsStages;
        for (TeamPick pick : team) {
            if (pick.position() != RESERVE_1 && pick.position() != RESERVE_2) {
                active.put(pick.position(), pick.riderId());
            }
        }
        // Reserve 1 goes in before reserve 2 (GR-13)
        team.stream().filter(pick -> pick.position() == RESERVE_1).forEach(pick -> reserves.add(pick.riderId()));
        team.stream().filter(pick -> pick.position() == RESERVE_2).forEach(pick -> reserves.add(pick.riderId()));
    }

    /**
     * @param stages all stages from 1 up to the one to score, in order
     * @return the outcome of the last of those stages
     */
    public static StageOutcome score(
        UUID playerId, List<TeamPick> team, List<StageResult> stages, Set<Integer> doublePointsStages
    ) {
        StageScoring scoring = new StageScoring(playerId, team, doublePointsStages);
        StageResult previous = null;
        for (StageResult stage : stages) {
            scoring.play(stage, previous);
            previous = stage;
        }
        return new StageOutcome(List.copyOf(scoring.scores), List.copyOf(scoring.substitutions));
    }

    private void play(StageResult stage, StageResult previous) {
        scores = new ArrayList<>();
        substitutions = new ArrayList<>();
        for (int position = 1; position <= NATIONALITY_POSITION; position++) {
            UUID rider = active.get(position);
            if (rider == null) {
                continue;
            }
            if (stage.withdrawals().contains(rider)) {
                add(stage, position, rider, ScoringRule.WITHDRAWAL, WITHDRAWAL_POINTS);
            } else {
                scoreRider(stage, previous, position, rider);
            }
        }
        scoreKluns(stage);
        replaceWithdrawnRiders(stage);
    }

    private void scoreRider(StageResult stage, StageResult previous, int position, UUID rider) {
        int place = stage.finishers().indexOf(rider) + 1;
        if (place > 0) {
            int factor = doublePointsStages.contains(stage.stageNumber()) ? 2 : 1;
            add(stage, position, rider, ScoringRule.STAGE_PLACING, factor * placingPoints(position, place));
        }
        if (position <= LAST_STANDARD_POSITION) {
            if (place == position) {
                add(stage, position, rider, ScoringRule.POSITION_BONUS, POSITION_BONUS);
            }
            if (rider.equals(stage.mostCombative())) {
                add(stage, position, rider, ScoringRule.MOST_COMBATIVE, MOST_COMBATIVE_POINTS);
            }
        }
        // Leaders after the previous stage earn their points in this one (SC-09)
        if (previous != null) {
            addJersey(stage, position, rider, previous.yellowJersey(), ScoringRule.YELLOW_JERSEY, YELLOW_POINTS);
            addJersey(stage, position, rider, previous.whiteJersey(), ScoringRule.WHITE_JERSEY, OTHER_JERSEY_POINTS);
            addJersey(stage, position, rider, previous.greenJersey(), ScoringRule.GREEN_JERSEY, OTHER_JERSEY_POINTS);
            addJersey(stage, position, rider, previous.polkaDotJersey(), ScoringRule.POLKA_DOT_JERSEY,
                OTHER_JERSEY_POINTS);
        }
    }

    private static int placingPoints(int position, int place) {
        if (position == NATIONALITY_POSITION && place > NATIONALITY_LAST_REGULAR_PLACE) {
            return NATIONALITY_LOW_PLACE_POINTS;
        }
        return place <= PLACING_POINTS.length ? PLACING_POINTS[place - 1] : 0;
    }

    private void addJersey(
        StageResult stage, int position, UUID rider, UUID leader, ScoringRule rule, int points
    ) {
        if (rider.equals(leader)) {
            add(stage, position, rider, rule, points);
        }
    }

    private void scoreKluns(StageResult stage) {
        UUID kluns = active.get(KLUNS);
        if (kluns == null) {
            return;
        }
        if (stage.withdrawals().contains(kluns)) {
            add(stage, KLUNS, kluns, ScoringRule.KLUNS_WITHDRAWAL, KLUNS_WITHDRAWAL_POINTS);
            active.remove(KLUNS);
            return;
        }
        int place = stage.finishers().indexOf(kluns) + 1;
        if (place > 0) {
            add(stage, KLUNS, kluns, ScoringRule.KLUNS_PLACING, klunsPlacingPoints(place));
        }
        int placeFromEnd = stage.lastFinishers().indexOf(kluns) + 1;
        if (placeFromEnd > 0) {
            add(stage, KLUNS, kluns, ScoringRule.KLUNS_LAST_FIVE,
                placeFromEnd == 1 ? KLUNS_LAST_POINTS : KLUNS_NEARLY_LAST_POINTS);
        }
    }

    private static int klunsPlacingPoints(int place) {
        if (place == 1) {
            return KLUNS_WINNER_POINTS;
        }
        return place <= LAST_STANDARD_POSITION ? KLUNS_TOP_10_POINTS : KLUNS_TOP_20_POINTS;
    }

    private void replaceWithdrawnRiders(StageResult stage) {
        // First, so that a reserve withdrawing in this same stage is not used (GR-15)
        reserves.removeAll(stage.withdrawals());
        for (int position = 1; position <= NATIONALITY_POSITION; position++) {
            UUID rider = active.get(position);
            if (rider == null || !stage.withdrawals().contains(rider)) {
                continue;
            }
            active.remove(position);
            // After the final stage there is nothing left to substitute for
            if (!reserves.isEmpty() && stage.stageNumber() < StageRules.FINAL_STAGE) {
                UUID replacement = reserves.remove();
                active.put(position, replacement);
                substitutions.add(new AppliedSubstitution(
                    playerId, stage.stageNumber(), position, rider, replacement));
            }
        }
    }

    private void add(StageResult stage, int position, UUID rider, ScoringRule rule, int points) {
        if (points != 0) {
            scores.add(new ScoreLine(playerId, stage.stageNumber(), position, rider, rule, points));
        }
    }
}
