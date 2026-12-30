package com.rvdijkz.tour.domain;

import java.util.UUID;

public record Prediction(Classification classification, int place, UUID riderId) {
}
