package com.rvdijkz.tour.service;

import com.rvdijkz.tour.domain.Edition;
import com.rvdijkz.tour.domain.EditionFacts;
import java.time.Instant;

public record EditionView(Edition edition, EditionFacts facts, Instant now) {
}
