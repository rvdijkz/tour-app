package com.rvdijkz.tour.domain;

import java.util.List;

/** Stage input as entered: riders are identified by race bib number (GR-28). */
public record StageInput(
    List<Integer> finishers,
    List<Integer> lastFinishers,
    Integer yellowJersey,
    Integer greenJersey,
    Integer polkaDotJersey,
    Integer whiteJersey,
    Integer mostCombative,
    List<Integer> withdrawals
) {
}
