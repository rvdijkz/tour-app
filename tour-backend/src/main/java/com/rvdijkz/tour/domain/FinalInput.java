package com.rvdijkz.tour.domain;

import java.util.List;
import java.util.Map;

/** Final results as entered, by race bib number. */
public record FinalInput(Map<Classification, List<Integer>> topFives, int finisherCount) {
}
