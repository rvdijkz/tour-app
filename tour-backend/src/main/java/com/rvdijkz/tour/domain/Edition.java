package com.rvdijkz.tour.domain;

import java.time.Instant;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

/**
 * @param firstClosedAt the first deadline that passed; kept when entry is reopened, because
 *                      visibility and the double-points lock do not reverse (AD-24, UI-12)
 */
public record Edition(
    UUID id,
    int year,
    Instant entryDeadline,
    Instant firstClosedAt,
    int reserveBudget,
    String position11Nationality,
    Set<Integer> doublePointsStages
) {

    public static final int DEFAULT_RESERVE_BUDGET = 20;
    public static final String DEFAULT_POSITION11_NATIONALITY = "FRA";

    public Edition {
        doublePointsStages = Set.copyOf(doublePointsStages);
    }

    public static Edition first(int year) {
        return new Edition(UUID.randomUUID(), year, null, null,
            DEFAULT_RESERVE_BUDGET, DEFAULT_POSITION11_NATIONALITY, Set.of());
    }

    /** Copies the configuration, but not the deadline or the locks (AD-29). */
    public Edition successor(int nextYear) {
        return new Edition(UUID.randomUUID(), nextYear, null, null,
            reserveBudget, position11Nationality, doublePointsStages);
    }

    public boolean entryClosedOnce(Instant now) {
        return firstClosedAt != null || deadlinePassed(now);
    }

    public boolean entryOpen(Instant now) {
        return entryDeadline != null && !deadlinePassed(now);
    }

    public Edition apply(SettingsChange change, EditionFacts facts, Instant now) {
        if (!facts.active()) {
            throw new RuleViolationException(ErrorCode.EDITION_READ_ONLY, "Historical editions cannot be changed");
        }
        int newBudget = change.reserveBudget() == null ? reserveBudget : change.reserveBudget();
        String newNationality = change.position11Nationality() == null
            ? position11Nationality
            : change.position11Nationality().toUpperCase(Locale.ROOT);
        Set<Integer> newStages = change.doublePointsStages() == null
            ? doublePointsStages
            : change.doublePointsStages();

        if (!NationalityCodes.isValid(newNationality)) {
            throw new RuleViolationException(ErrorCode.VALIDATION_FAILED,
                "The nationality must be a country code such as FRA or NED");
        }
        requireTeamRulesUnlocked(newBudget, newNationality, facts);
        if (!newStages.equals(doublePointsStages) && entryClosedOnce(now)) {
            throw new RuleViolationException(ErrorCode.SETTING_LOCKED,
                "Double-points stages are locked once the entry deadline has been reached");
        }
        Instant newDeadline = entryDeadline;
        Instant newFirstClosedAt = firstClosedAt;
        if (change.entryDeadline() != null && !change.entryDeadline().equals(entryDeadline)) {
            requireDeadlineChangeAllowed(change.entryDeadline(), facts, now);
            newDeadline = change.entryDeadline();
            if (newFirstClosedAt == null && deadlinePassed(now)) {
                newFirstClosedAt = entryDeadline;
            }
        }
        return new Edition(id, year, newDeadline, newFirstClosedAt, newBudget, newNationality, newStages);
    }

    private boolean deadlinePassed(Instant now) {
        return entryDeadline != null && !now.isBefore(entryDeadline);
    }

    private void requireTeamRulesUnlocked(int newBudget, String newNationality, EditionFacts facts) {
        boolean changed = newBudget != reserveBudget || !newNationality.equals(position11Nationality);
        if (changed && facts.teamSaved()) {
            throw new RuleViolationException(ErrorCode.SETTING_LOCKED,
                "Reserve budget and nationality are locked once a team has been saved");
        }
    }

    private void requireDeadlineChangeAllowed(Instant deadline, EditionFacts facts, Instant now) {
        if (!deadline.isAfter(now)) {
            throw new RuleViolationException(ErrorCode.VALIDATION_FAILED, "The entry deadline must be in the future");
        }
        if (entryClosedOnce(now) && facts.stageSaved()) {
            throw new RuleViolationException(ErrorCode.REOPENING_NOT_ALLOWED,
                "Entry cannot be reopened after a stage result has been saved");
        }
    }
}
