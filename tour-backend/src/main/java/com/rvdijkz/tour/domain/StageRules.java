package com.rvdijkz.tour.domain;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/** Validates stage input as a whole; nothing is saved when any part is invalid (AD-07). */
public final class StageRules {

    public static final int FINAL_STAGE = 21;

    private StageRules() {
    }

    /** @param withdrawnEarlier riders who left the race in a preceding stage */
    public static StageResult toResult(
        int stageNumber, StageInput input, Map<Integer, Rider> ridersByBib, Set<UUID> withdrawnEarlier
    ) {
        Resolver resolver = new Resolver(ridersByBib, withdrawnEarlier);
        StageResult result = new StageResult(
            stageNumber,
            resolver.resolveAll("finishers", input.finishers()),
            resolver.resolveAll("lastFinishers", input.lastFinishers()),
            resolver.resolve("yellowJersey", input.yellowJersey()),
            resolver.resolve("greenJersey", input.greenJersey()),
            resolver.resolve("polkaDotJersey", input.polkaDotJersey()),
            resolver.resolve("whiteJersey", input.whiteJersey()),
            input.mostCombative() == null ? null : resolver.resolve("mostCombative", input.mostCombative()),
            resolver.resolveAll("withdrawals", input.withdrawals()));

        resolver.requireDisjoint("lastFinishers", input.lastFinishers(), input.finishers(),
            "is also in the top 20");
        resolver.requireDisjoint("withdrawals", input.withdrawals(), input.finishers(),
            "is also in the top 20");
        resolver.requireDisjoint("withdrawals", input.withdrawals(), input.lastFinishers(),
            "is also in the last five");
        // A withdrawing rider can still be most combative, but cannot lead a classification afterwards
        resolver.requireDisjoint("yellowJersey", List.of(input.yellowJersey()), input.withdrawals(), "has withdrawn");
        resolver.requireDisjoint("greenJersey", List.of(input.greenJersey()), input.withdrawals(), "has withdrawn");
        resolver.requireDisjoint("polkaDotJersey", List.of(input.polkaDotJersey()), input.withdrawals(),
            "has withdrawn");
        resolver.requireDisjoint("whiteJersey", List.of(input.whiteJersey()), input.withdrawals(), "has withdrawn");
        resolver.throwIfInvalid("The stage result is invalid");
        return result;
    }

    /** Turns bib numbers into rider IDs and collects everything that is wrong with them. */
    static final class Resolver {

        private final Map<Integer, Rider> ridersByBib;
        private final Set<UUID> withdrawn;
        private final List<Violation> violations = new ArrayList<>();

        Resolver(Map<Integer, Rider> ridersByBib, Set<UUID> withdrawn) {
            this.ridersByBib = ridersByBib;
            this.withdrawn = withdrawn;
        }

        UUID resolve(String field, Integer bib) {
            Rider rider = ridersByBib.get(bib);
            if (rider == null) {
                add(field, "No rider has race bib number " + bib);
                return null;
            }
            if (withdrawn.contains(rider.id())) {
                add(field, "Rider " + bib + " withdrew earlier");
            }
            return rider.id();
        }

        List<UUID> resolveAll(String field, List<Integer> bibs) {
            List<UUID> riderIds = new ArrayList<>();
            Set<Integer> seen = new HashSet<>();
            for (Integer bib : bibs) {
                if (!seen.add(bib)) {
                    add(field, "Rider " + bib + " occurs more than once");
                }
                riderIds.add(resolve(field, bib));
            }
            return riderIds;
        }

        void requireDisjoint(String field, List<Integer> bibs, List<Integer> others, String problem) {
            bibs.stream().filter(others::contains).forEach(bib -> add(field, "Rider " + bib + " " + problem));
        }

        void add(String field, String message) {
            violations.add(new Violation(field, null, message));
        }

        void throwIfInvalid(String message) {
            if (!violations.isEmpty()) {
                throw new RuleViolationException(ErrorCode.VALIDATION_FAILED, message, violations);
            }
        }
    }
}
