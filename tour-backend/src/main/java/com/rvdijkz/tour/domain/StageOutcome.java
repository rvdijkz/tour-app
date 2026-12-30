package com.rvdijkz.tour.domain;

import java.util.List;

public record StageOutcome(List<ScoreLine> scores, List<AppliedSubstitution> substitutions) {
}
