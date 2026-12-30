package com.rvdijkz.tour.service;

import com.rvdijkz.tour.domain.CalculationStatus;

/** @param status null when nothing has been saved for this stage */
public record StageStatusView(int stageNumber, boolean doublePoints, boolean editable, CalculationStatus status) {
}
