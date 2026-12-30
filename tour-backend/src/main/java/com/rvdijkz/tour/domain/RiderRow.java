package com.rvdijkz.tour.domain;

import java.math.BigDecimal;

/** One unvalidated spreadsheet row. Numbers are null when the cell is not numeric. */
public record RiderRow(int row, String name, BigDecimal number, BigDecimal value, String nationality) {
}
