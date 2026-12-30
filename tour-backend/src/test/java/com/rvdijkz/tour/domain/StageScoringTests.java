package com.rvdijkz.tour.domain;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import static org.assertj.core.api.Assertions.assertThat;

/** The examples come from the acceptance criteria in docs/scoring.md and docs/game-rules.md. */
class StageScoringTests {

    private static final UUID PLAYER = new UUID(1, 0);
    private static final List<TeamPick> TEAM = IntStream.rangeClosed(1, 14)
        .mapToObj(position -> new TeamPick(position, rider(position)))
        .toList();
    private static final int OUTSIDER = 99;

    @ParameterizedTest
    @CsvSource({
        // position, place, ordinary, double; the position bonus is never doubled
        "1, 1, 14, 26", "2, 1, 12, 24", "4, 4, 9, 16", "1, 10, 1, 2", "1, 11, 0, 0", "10, 10, 3, 4",
        "11, 1, 12, 24", "11, 8, 3, 6", "11, 9, 3, 6", "11, 10, 3, 6", "11, 11, 3, 6", "11, 20, 3, 6",
        "14, 1, -15, -15", "14, 2, -10, -10", "14, 10, -10, -10", "14, 11, -5, -5", "14, 20, -5, -5",
        "12, 1, 0, 0", "13, 1, 0, 0"
    })
    void placingPoints(int position, int place, int ordinary, int doubled) {
        StageResult stage = stage(1).finisher(place, position).build();

        assertThat(points(Set.of(), stage)).isEqualTo(ordinary);
        assertThat(points(Set.of(1), stage)).isEqualTo(doubled);
    }

    @ParameterizedTest
    @CsvSource({"1, 5", "2, 2", "5, 2"})
    void klunsScoresInTheLastFive(int placeFromEnd, int expected) {
        assertThat(points(Set.of(1), stage(1).last(placeFromEnd, 14).build())).isEqualTo(expected);
    }

    @Test
    void mostCombativeCountsForPositionsOneToTenOnly() {
        assertThat(points(Set.of(1), stage(1).combative(10).build())).isEqualTo(5);
        assertThat(points(Set.of(), stage(1).combative(11).build())).isZero();
        assertThat(points(Set.of(), stage(1).combative(14).build())).isZero();
    }

    @Test
    void jerseysScoreInTheNextStageAndAddUp() {
        StageResult first = stage(1).yellow(3).white(3).build();

        assertThat(points(Set.of(), first)).isZero();
        assertThat(points(Set.of(2), first, stage(2).build())).isEqualTo(4);
        assertThat(points(Set.of(), first, stage(2).build(), stage(3).build())).isZero();
    }

    @Test
    void withdrawingRiderCostsExactlyTwoPointsOnce() {
        StageResult first = stage(1).yellow(3).build();
        StageResult second = stage(2).combative(3).withdraw(3).build();

        assertThat(points(Set.of(2), first, second)).isEqualTo(-2);
        assertThat(points(Set.of(), first, second, stage(3).build())).isZero();
    }

    @Test
    void reserveStartsScoringInTheNextStageIncludingJerseys() {
        StageResult first = stage(1).finisher(1, 12).yellow(12).withdraw(8).build();
        StageResult second = stage(2).finisher(8, 12).build();

        assertThat(points(Set.of(), first)).isEqualTo(-2);
        // Place 8 in position 8: 3 + 2 bonus, plus 3 for yellow
        assertThat(points(Set.of(), first, second)).isEqualTo(8);
    }

    @Test
    void reservesFillTheLowestPositionFirst() {
        assertThat(substitutions(stage(1).withdraw(8, 3).build())).containsExactly("3: 3->12", "8: 8->13");
    }

    @Test
    void activatedReserveKeepsItsPosition() {
        StageResult first = stage(1).withdraw(8).build();

        assertThat(substitutions(first, stage(2).withdraw(3).build())).containsExactly("3: 3->13");
    }

    @Test
    void activatedReserveCanBeReplacedAndCostsTwoPoints() {
        StageResult first = stage(1).withdraw(8).build();
        StageResult second = stage(2).withdraw(12).build();

        assertThat(points(Set.of(2), first, second)).isEqualTo(-2);
        assertThat(substitutions(first, second)).containsExactly("8: 12->13");
    }

    @Test
    void withdrawnReserveIsSkippedWithoutDeduction() {
        StageResult first = stage(1).withdraw(12).build();

        assertThat(points(Set.of(), first)).isZero();
        assertThat(substitutions(first, stage(2).withdraw(3).build())).containsExactly("3: 3->13");
        // Also when the reserve leaves in the very stage in which it would be needed
        assertThat(substitutions(stage(1).withdraw(3, 12).build())).containsExactly("3: 3->13");
    }

    @Test
    void reserveInheritsPositionElevenScoring() {
        assertThat(points(Set.of(), stage(1).withdraw(11).build(), stage(2).finisher(20, 12).build())).isEqualTo(3);
    }

    @Test
    void positionStaysEmptyWithoutReserves() {
        StageResult first = stage(1).withdraw(1, 2, 3).build();

        assertThat(substitutions(first)).containsExactly("1: 1->12", "2: 2->13");
        assertThat(points(Set.of(), first, stage(2).finisher(3, 3).build())).isZero();
    }

    @Test
    void withdrawnKlunsScoresOnceAndIsNotReplaced() {
        StageResult first = stage(1).withdraw(14).build();

        assertThat(points(Set.of(1), first)).isEqualTo(5);
        assertThat(substitutions(first)).isEmpty();
        assertThat(points(Set.of(), first, stage(2).build())).isZero();
    }

    private static int points(Set<Integer> doublePointsStages, StageResult... stages) {
        return StageScoring.score(PLAYER, TEAM, List.of(stages), doublePointsStages).scores().stream()
            .mapToInt(ScoreLine::points)
            .sum();
    }

    private static List<String> substitutions(StageResult... stages) {
        return StageScoring.score(PLAYER, TEAM, List.of(stages), Set.of()).substitutions().stream()
            .map(applied -> applied.position() + ": " + applied.withdrawnRiderId().getLeastSignificantBits()
                + "->" + applied.replacementRiderId().getLeastSignificantBits())
            .toList();
    }

    private static UUID rider(int number) {
        return new UUID(0, number);
    }

    private static StageBuilder stage(int number) {
        return new StageBuilder(number);
    }

    /** A stage in which only riders outside the team are involved, unless specified otherwise. */
    private static final class StageBuilder {

        private final int number;
        private final List<UUID> finishers = new ArrayList<>();
        private final List<UUID> lastFinishers = new ArrayList<>();
        private final List<UUID> withdrawals = new ArrayList<>();
        private UUID yellow = rider(OUTSIDER);
        private UUID white = rider(OUTSIDER);
        private UUID combative;

        StageBuilder(int number) {
            this.number = number;
            IntStream.range(100, 120).forEach(outsider -> finishers.add(rider(outsider)));
            IntStream.range(120, 125).forEach(outsider -> lastFinishers.add(rider(outsider)));
        }

        StageBuilder finisher(int place, int riderNumber) {
            finishers.set(place - 1, rider(riderNumber));
            return this;
        }

        StageBuilder last(int placeFromEnd, int riderNumber) {
            lastFinishers.set(placeFromEnd - 1, rider(riderNumber));
            return this;
        }

        StageBuilder yellow(int riderNumber) {
            yellow = rider(riderNumber);
            return this;
        }

        StageBuilder white(int riderNumber) {
            white = rider(riderNumber);
            return this;
        }

        StageBuilder combative(int riderNumber) {
            combative = rider(riderNumber);
            return this;
        }

        StageBuilder withdraw(int... riderNumbers) {
            IntStream.of(riderNumbers).forEach(riderNumber -> withdrawals.add(rider(riderNumber)));
            return this;
        }

        StageResult build() {
            return new StageResult(number, finishers, lastFinishers, yellow, rider(OUTSIDER), rider(OUTSIDER),
                white, combative, withdrawals);
        }
    }
}
