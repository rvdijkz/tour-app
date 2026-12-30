package com.rvdijkz.tour.service;

import com.rvdijkz.tour.domain.Edition;
import com.rvdijkz.tour.domain.EditionFacts;
import com.rvdijkz.tour.domain.ErrorCode;
import com.rvdijkz.tour.domain.Rider;
import com.rvdijkz.tour.domain.RiderOrder;
import com.rvdijkz.tour.domain.RuleViolationException;
import com.rvdijkz.tour.domain.SettingsChange;
import com.rvdijkz.tour.domain.port.EditionProgress;
import com.rvdijkz.tour.domain.port.EditionStore;
import com.rvdijkz.tour.domain.port.RiderStore;
import java.time.Clock;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class EditionService {

    private static final int FINAL_STAGE = 21;

    private final EditionStore editions;
    private final RiderStore riders;
    private final EditionProgress progress;
    private final Clock clock;

    public EditionService(EditionStore editions, RiderStore riders, EditionProgress progress, Clock clock) {
        this.editions = editions;
        this.riders = riders;
        this.progress = progress;
        this.clock = clock;
    }

    public List<EditionView> listEditions() {
        return editions.findAll().stream().map(this::view).toList();
    }

    public EditionView getEdition(UUID id) {
        return view(editions.findById(id).orElseThrow(EditionService::notFound));
    }

    public List<Rider> listRiders(UUID editionId, RiderOrder order) {
        getEdition(editionId);
        return riders.findByEdition(editionId).stream().sorted(order.comparator()).toList();
    }

    public Map<UUID, Rider> ridersById(UUID editionId) {
        return riders.findByEdition(editionId).stream().collect(Collectors.toMap(Rider::id, Function.identity()));
    }

    @Transactional
    public EditionView createEdition(int year) {
        // Locked, so that stage 21 cannot be corrected while its edition becomes historical
        Optional<Edition> latest = editions.findLatest().flatMap(edition -> editions.findByIdForUpdate(edition.id()));
        latest.ifPresent(previous -> requireSuccessorAllowed(previous, year));
        Edition edition = latest.map(previous -> previous.successor(year)).orElseGet(() -> Edition.first(year));
        editions.save(edition);
        return view(edition);
    }

    @Transactional
    public EditionView updateSettings(UUID id, SettingsChange change) {
        Edition edition = editions.findByIdForUpdate(id).orElseThrow(EditionService::notFound);
        Edition updated = edition.apply(change, facts(edition), clock.instant());
        editions.save(updated);
        return view(updated);
    }

    private void requireSuccessorAllowed(Edition previous, int year) {
        if (year <= previous.year()) {
            throw new RuleViolationException(ErrorCode.EDITION_YEAR_NOT_LATER,
                "The year must be later than " + previous.year());
        }
        if (!progress.isStagePublished(previous.id(), FINAL_STAGE)) {
            throw new RuleViolationException(ErrorCode.PREVIOUS_EDITION_NOT_FINISHED,
                "Stage 21 of " + previous.year() + " has not been calculated and published");
        }
    }

    private EditionView view(Edition edition) {
        return new EditionView(edition, facts(edition), clock.instant());
    }

    private EditionFacts facts(Edition edition) {
        boolean active = editions.findLatest().map(latest -> latest.id().equals(edition.id())).orElse(false);
        return new EditionFacts(active, progress.hasSavedTeam(edition.id()), progress.hasSavedStage(edition.id()));
    }

    private static RuleViolationException notFound() {
        return new RuleViolationException(ErrorCode.NOT_FOUND, "Edition not found");
    }
}
