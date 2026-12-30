package com.rvdijkz.tour.domain;

import java.util.List;
import java.util.Map;
import java.util.UUID;

public record FinalResult(Map<Classification, List<UUID>> topFives, int finisherCount) {
}
