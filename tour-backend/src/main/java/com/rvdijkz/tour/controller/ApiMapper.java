package com.rvdijkz.tour.controller;

import com.rvdijkz.tour.domain.Edition;
import com.rvdijkz.tour.domain.EditionFacts;
import com.rvdijkz.tour.service.EditionView;
import java.time.Instant;
import java.time.ZoneId;

final class ApiMapper {

    private static final ZoneId GAME_ZONE = ZoneId.of("Europe/Amsterdam");

    private ApiMapper() {
    }

    static com.rvdijkz.tour.api.model.Edition toApi(EditionView view) {
        Edition edition = view.edition();
        EditionFacts facts = view.facts();
        Instant now = view.now();
        boolean closedOnce = edition.entryClosedOnce(now);

        var settings = new com.rvdijkz.tour.api.model.EditionSettings()
            .reserveBudget(edition.reserveBudget())
            .position11Nationality(edition.position11Nationality())
            .doublePointsStages(edition.doublePointsStages().stream().sorted().toList())
            .entryOpen(facts.active() && edition.entryOpen(now))
            .teamRulesLocked(!facts.active() || facts.teamSaved())
            .doublePointsLocked(!facts.active() || closedOnce)
            .reopeningAllowed(facts.active() && closedOnce && !facts.stageSaved());
        if (edition.entryDeadline() != null) {
            settings.entryDeadline(edition.entryDeadline().atZone(GAME_ZONE).toOffsetDateTime());
        }
        return new com.rvdijkz.tour.api.model.Edition()
            .id(edition.id())
            .year(edition.year())
            .active(facts.active())
            .settings(settings);
    }

    static com.rvdijkz.tour.api.model.Rider toApi(com.rvdijkz.tour.domain.Rider rider) {
        return new com.rvdijkz.tour.api.model.Rider()
            .id(rider.id())
            .name(rider.name())
            .gameNumber(rider.gameNumber())
            .raceBibNumber(rider.raceBibNumber())
            .value(rider.value())
            .nationality(rider.nationality());
    }
}
