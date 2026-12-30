package com.rvdijkz.tour.domain;

import java.util.List;

public class RuleViolationException extends RuntimeException {

    private final ErrorCode code;
    private final transient List<Violation> violations;

    public RuleViolationException(ErrorCode code, String message) {
        this(code, message, List.of());
    }

    public RuleViolationException(ErrorCode code, String message, List<Violation> violations) {
        super(message);
        this.code = code;
        this.violations = List.copyOf(violations);
    }

    public ErrorCode code() {
        return code;
    }

    public List<Violation> violations() {
        return violations;
    }
}
