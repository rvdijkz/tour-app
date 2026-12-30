package com.rvdijkz.tour.domain;

import java.util.EnumMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

public final class FinalRules {

    private static final int TOP_FIVE_POINTS = 3;
    private static final int EXACT_PLACE_BONUS = 1;

    private FinalRules() {
    }

    public static FinalResult toResult(FinalInput input, Map<Integer, Rider> ridersByBib, Set<UUID> withdrawn) {
        StageRules.Resolver resolver = new StageRules.Resolver(ridersByBib, withdrawn);
        Map<Classification, List<UUID>> topFives = new EnumMap<>(Classification.class);
        input.topFives().forEach((classification, bibs) ->
            topFives.put(classification, resolver.resolveAll(classification.name().toLowerCase(Locale.ROOT), bibs)));
        if (input.finisherCount() > ridersByBib.size()) {
            resolver.add("finisherCount", "There are only " + ridersByBib.size() + " riders");
        }
        resolver.throwIfInvalid("The final results are invalid");
        return new FinalResult(topFives, input.finisherCount());
    }

    /** One score per prediction, including those worth nothing (SC-16, SC-17). */
    public static List<PredictionScore> score(UUID playerId, List<Prediction> predictions, FinalResult result) {
        return predictions.stream()
            .map(prediction -> {
                int place = result.topFives().get(prediction.classification()).indexOf(prediction.riderId()) + 1;
                return new PredictionScore(playerId, prediction,
                    place > 0 ? TOP_FIVE_POINTS : 0,
                    place == prediction.place() ? EXACT_PLACE_BONUS : 0);
            })
            .toList();
    }
}
