package com.rvdijkz.tour.domain;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

/** Validates a whole import; one invalid row rejects everything (AD-05, GR-05). */
public final class RiderImportRules {

    private static final int MIN_VALUE = 2;
    private static final int MAX_VALUE = 86;
    private static final int MAX_NAME_LENGTH = 200;

    private RiderImportRules() {
    }

    public static List<Rider> toRiders(UUID editionId, List<RiderRow> rows) {
        List<Violation> violations = new ArrayList<>();
        List<Rider> riders = new ArrayList<>();
        Set<Integer> numbers = new HashSet<>();
        if (rows.isEmpty()) {
            violations.add(new Violation("file", null, "The file contains no riders"));
        }
        for (RiderRow row : rows) {
            int errorsBefore = violations.size();
            validateName(row, violations);
            Integer number = wholeNumber(row.number(), 1, Integer.MAX_VALUE);
            if (number == null) {
                violations.add(new Violation("Number", row.row(), "Must be a positive whole number"));
            } else if (!numbers.add(number)) {
                violations.add(new Violation("Number", row.row(), "Number " + number + " occurs more than once"));
            }
            Integer value = wholeNumber(row.value(), MIN_VALUE, MAX_VALUE);
            if (value == null) {
                violations.add(new Violation("Value", row.row(), "Must be a whole number from 2 through 86"));
            }
            if (!NationalityCodes.isValid(row.nationality())) {
                violations.add(new Violation("Nationality", row.row(), "Must be a country code such as FRA or NED"));
            }
            if (violations.size() == errorsBefore) {
                // The race bib number starts out equal to the game number (GR-06)
                riders.add(new Rider(UUID.randomUUID(), editionId, row.name(), number, number, value,
                    row.nationality().toUpperCase(Locale.ROOT)));
            }
        }
        if (!violations.isEmpty()) {
            throw new RuleViolationException(ErrorCode.RIDER_IMPORT_INVALID,
                "The import was rejected; no riders were imported", violations);
        }
        return riders;
    }

    private static void validateName(RiderRow row, List<Violation> violations) {
        if (row.name() == null || row.name().isBlank() || row.name().length() > MAX_NAME_LENGTH) {
            violations.add(new Violation("Name", row.row(), "Is required, at most 200 characters"));
        }
    }

    private static Integer wholeNumber(BigDecimal number, int min, int max) {
        if (number == null
            || number.stripTrailingZeros().scale() > 0
            || number.compareTo(BigDecimal.valueOf(min)) < 0
            || number.compareTo(BigDecimal.valueOf(max)) > 0) {
            return null;
        }
        return number.intValueExact();
    }
}
