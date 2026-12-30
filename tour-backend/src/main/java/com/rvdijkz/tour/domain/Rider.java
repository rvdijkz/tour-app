package com.rvdijkz.tour.domain;

import java.util.UUID;

public record Rider(
    UUID id,
    UUID editionId,
    String name,
    int gameNumber,
    int raceBibNumber,
    int value,
    String nationality
) {
}
