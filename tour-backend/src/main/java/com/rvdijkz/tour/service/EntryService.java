package com.rvdijkz.tour.service;

import com.rvdijkz.tour.domain.Edition;
import com.rvdijkz.tour.domain.EntryData;
import com.rvdijkz.tour.domain.EntryKind;
import com.rvdijkz.tour.domain.EntryRules;
import com.rvdijkz.tour.domain.EntryVersion;
import com.rvdijkz.tour.domain.ErrorCode;
import com.rvdijkz.tour.domain.Rider;
import com.rvdijkz.tour.domain.RuleViolationException;
import com.rvdijkz.tour.domain.Violation;
import com.rvdijkz.tour.domain.port.EditionProgress;
import com.rvdijkz.tour.domain.port.EditionStore;
import com.rvdijkz.tour.domain.port.EntryStore;
import com.rvdijkz.tour.domain.port.RiderStore;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class EntryService {

    private final EditionStore editions;
    private final RiderStore riders;
    private final EntryStore entries;
    private final EditionProgress progress;
    private final Clock clock;

    public EntryService(
        EditionStore editions, RiderStore riders, EntryStore entries, EditionProgress progress, Clock clock
    ) {
        this.editions = editions;
        this.riders = riders;
        this.entries = entries;
        this.progress = progress;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public MyEntryView getEntry(UUID editionId, UUID playerId) {
        Edition edition = editions.findById(editionId).orElseThrow(EntryService::editionNotFound);
        return view(edition, playerId);
    }

    @Transactional
    public MyEntryView saveDraft(UUID editionId, UUID playerId, EntryData data) {
        Edition edition = lockForEditing(editionId);
        EntryRules.requireConsistent(data, ridersById(editionId));
        store(edition, playerId, EntryKind.DRAFT, data);
        return view(edition, playerId);
    }

    @Transactional
    public MyEntryView submit(UUID editionId, UUID playerId, EntryData data) {
        Edition edition = lockForEditing(editionId);
        Map<UUID, Rider> ridersById = ridersById(editionId);
        EntryRules.requireConsistent(data, ridersById);
        List<Violation> violations = EntryRules.submissionViolations(data, ridersById, edition);
        if (!violations.isEmpty()) {
            throw new RuleViolationException(ErrorCode.ENTRY_INVALID, "The entry cannot be submitted", violations);
        }
        store(edition, playerId, EntryKind.DRAFT, data);
        store(edition, playerId, EntryKind.SUBMITTED, data);
        return view(edition, playerId);
    }

    /** The lock also serialises against deadline changes and rider imports. */
    private Edition lockForEditing(UUID editionId) {
        Edition edition = editions.findByIdForUpdate(editionId).orElseThrow(EntryService::editionNotFound);
        if (!isActive(edition)) {
            throw new RuleViolationException(ErrorCode.EDITION_READ_ONLY, "Historical editions cannot be changed");
        }
        if (edition.entryDeadline() == null) {
            throw new RuleViolationException(ErrorCode.ENTRY_DEADLINE_NOT_SET, "Entry has not been opened yet");
        }
        if (!edition.entryOpen(clock.instant())) {
            throw new RuleViolationException(ErrorCode.ENTRY_CLOSED, "The entry deadline has passed");
        }
        return edition;
    }

    private void store(Edition edition, UUID playerId, EntryKind kind, EntryData data) {
        Instant now = clock.instant();
        entries.replace(new EntryVersion(edition.id(), playerId, kind, data, now));
        if (!data.team().isEmpty()) {
            progress.markTeamSaved(edition.id());
        }
        if (!data.predictions().isEmpty()) {
            progress.markPredictionSaved(edition.id());
        }
    }

    private MyEntryView view(Edition edition, UUID playerId) {
        EntryVersion draft = entries.find(edition.id(), playerId, EntryKind.DRAFT).orElse(null);
        EntryVersion submitted = entries.find(edition.id(), playerId, EntryKind.SUBMITTED).orElse(null);
        List<Violation> violations = draft == null
            ? List.of()
            : EntryRules.submissionViolations(draft.data(), ridersById(edition.id()), edition);
        boolean editable = isActive(edition) && edition.entryOpen(clock.instant());
        return new MyEntryView(edition.id(), editable, draft, submitted, violations);
    }

    private boolean isActive(Edition edition) {
        return editions.findLatest().map(latest -> latest.id().equals(edition.id())).orElse(false);
    }

    private Map<UUID, Rider> ridersById(UUID editionId) {
        return riders.findByEdition(editionId).stream()
            .collect(Collectors.toMap(Rider::id, Function.identity()));
    }

    private static RuleViolationException editionNotFound() {
        return new RuleViolationException(ErrorCode.NOT_FOUND, "Edition not found");
    }
}
