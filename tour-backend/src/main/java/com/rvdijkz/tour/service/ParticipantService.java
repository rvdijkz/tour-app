package com.rvdijkz.tour.service;

import com.rvdijkz.tour.domain.Edition;
import com.rvdijkz.tour.domain.EntryKind;
import com.rvdijkz.tour.domain.EntryVersion;
import com.rvdijkz.tour.domain.ErrorCode;
import com.rvdijkz.tour.domain.Rider;
import com.rvdijkz.tour.domain.RuleViolationException;
import com.rvdijkz.tour.domain.port.EditionStore;
import com.rvdijkz.tour.domain.port.EntryStore;
import com.rvdijkz.tour.domain.port.RiderStore;
import java.time.Clock;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Public view of accepted entries. Nothing is visible before the deadline is first reached (UI-11, UI-12). */
@Service
@Transactional(readOnly = true)
public class ParticipantService {

    public record ParticipantEntry(EntryVersion entry, Map<UUID, Rider> riders) {
    }

    private final EditionStore editions;
    private final EntryStore entries;
    private final RiderStore riders;
    private final Clock clock;

    public ParticipantService(EditionStore editions, EntryStore entries, RiderStore riders, Clock clock) {
        this.editions = editions;
        this.entries = entries;
        this.riders = riders;
        this.clock = clock;
    }

    public List<EntryVersion> listParticipants(UUID editionId) {
        Edition edition = editions.findById(editionId)
            .orElseThrow(() -> new RuleViolationException(ErrorCode.NOT_FOUND, "Edition not found"));
        if (!edition.entryClosedOnce(clock.instant())) {
            return List.of();
        }
        return entries.findAll(editionId, EntryKind.SUBMITTED).stream()
            .sorted(Comparator.comparing(version -> version.data().teamName(), String.CASE_INSENSITIVE_ORDER))
            .toList();
    }

    public ParticipantEntry getParticipant(UUID editionId, UUID playerId) {
        EntryVersion entry = listParticipants(editionId).stream()
            .filter(version -> version.playerId().equals(playerId))
            .findFirst()
            .orElseThrow(() -> new RuleViolationException(ErrorCode.NOT_FOUND, "Participant not found"));
        Map<UUID, Rider> ridersById = riders.findByEdition(editionId).stream()
            .collect(Collectors.toMap(Rider::id, Function.identity()));
        return new ParticipantEntry(entry, ridersById);
    }
}
