package com.rvdijkz.tour.domain;

import java.util.Comparator;

public enum RiderOrder {
    GAME_NUMBER(Comparator.comparingInt(Rider::gameNumber)),
    VALUE(Comparator.comparingInt(Rider::value).thenComparingInt(Rider::gameNumber)),
    NATIONALITY(Comparator.comparing(Rider::nationality).thenComparingInt(Rider::gameNumber));

    private final Comparator<Rider> comparator;

    RiderOrder(Comparator<Rider> comparator) {
        this.comparator = comparator;
    }

    public Comparator<Rider> comparator() {
        return comparator;
    }
}
