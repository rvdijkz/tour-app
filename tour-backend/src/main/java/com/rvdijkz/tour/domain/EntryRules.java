package com.rvdijkz.tour.domain;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.IntPredicate;

public final class EntryRules {

    private static final int TEAM_SIZE = 14;
    private static final int PREDICTION_PLACES = 5;
    private static final int MAIN_BUDGET = 100;
    private static final int LAST_MAIN_POSITION = 11;
    private static final int NATIONALITY_POSITION = 11;
    private static final int FIRST_RESERVE_POSITION = 12;
    private static final int LAST_RESERVE_POSITION = 13;

    private EntryRules() {
    }

    /** Problems that make even a draft unacceptable: unknown riders and duplicates (GR-10, GR-21). */
    public static void requireConsistent(EntryData entry, Map<UUID, Rider> riders) {
        List<Violation> violations = new ArrayList<>();
        Set<Object> seen = new HashSet<>();
        for (TeamPick pick : entry.team()) {
            if (!riders.containsKey(pick.riderId())) {
                violations.add(violation("team", "Unknown rider in position " + pick.position()));
            }
            if (!seen.add("position " + pick.position())) {
                violations.add(violation("team", "Position " + pick.position() + " is filled twice"));
            }
            if (!seen.add(pick.riderId())) {
                violations.add(violation("team", "A rider occurs more than once in the team"));
            }
        }
        Set<Object> predicted = new HashSet<>();
        for (Prediction prediction : entry.predictions()) {
            if (!riders.containsKey(prediction.riderId())) {
                violations.add(violation("predictions", "Unknown rider in " + prediction.classification()));
            }
            if (!predicted.add(prediction.classification() + " place " + prediction.place())) {
                violations.add(violation("predictions",
                    prediction.classification() + " place " + prediction.place() + " is filled twice"));
            }
            if (!predicted.add(prediction.classification() + " " + prediction.riderId())) {
                violations.add(violation("predictions",
                    "A rider occurs more than once in " + prediction.classification()));
            }
        }
        if (!violations.isEmpty()) {
            throw new RuleViolationException(ErrorCode.VALIDATION_FAILED, "The entry is inconsistent", violations);
        }
    }

    /** Everything that blocks final submission. The entry must already be consistent. */
    public static List<Violation> submissionViolations(EntryData entry, Map<UUID, Rider> riders, Edition edition) {
        List<Violation> violations = new ArrayList<>();
        requirePresent(entry.playerName(), "playerName", "Your name is required", violations);
        requirePresent(entry.teamName(), "teamName", "A team name is required", violations);
        requirePresent(entry.predictedFinisherCount(), "predictedFinisherCount",
            "The number of finishers is required", violations);
        if (entry.team().size() < TEAM_SIZE) {
            violations.add(violation("team", "The team needs " + TEAM_SIZE + " riders"));
        }
        if (entry.predictions().size() < PREDICTION_PLACES * Classification.values().length) {
            violations.add(violation("predictions", "All three top fives must be complete"));
        }
        if (totalValue(entry, riders, position -> position <= LAST_MAIN_POSITION) > MAIN_BUDGET) {
            violations.add(violation("team", "Positions 1-11 exceed the budget of " + MAIN_BUDGET));
        }
        if (totalValue(entry, riders, EntryRules::isReserve) > edition.reserveBudget()) {
            violations.add(violation("team", "The reserves exceed the budget of " + edition.reserveBudget()));
        }
        boolean wrongNationality = entry.team().stream()
            .filter(pick -> pick.position() == NATIONALITY_POSITION)
            .anyMatch(pick -> !riders.get(pick.riderId()).nationality()
                .equalsIgnoreCase(edition.position11Nationality()));
        if (wrongNationality) {
            violations.add(violation("team", "Position 11 requires a " + edition.position11Nationality() + " rider"));
        }
        return violations;
    }

    private static boolean isReserve(int position) {
        return position >= FIRST_RESERVE_POSITION && position <= LAST_RESERVE_POSITION;
    }

    private static int totalValue(EntryData entry, Map<UUID, Rider> riders, IntPredicate positions) {
        return entry.team().stream()
            .filter(pick -> positions.test(pick.position()))
            .mapToInt(pick -> riders.get(pick.riderId()).value())
            .sum();
    }

    private static void requirePresent(Object value, String field, String message, List<Violation> violations) {
        if (value == null) {
            violations.add(violation(field, message));
        }
    }

    private static Violation violation(String field, String message) {
        return new Violation(field, null, message);
    }
}
