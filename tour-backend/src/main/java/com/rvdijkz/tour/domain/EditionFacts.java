package com.rvdijkz.tour.domain;

/** Circumstances outside the edition itself that decide what may still change. */
public record EditionFacts(boolean active, boolean teamSaved, boolean stageSaved) {
}
