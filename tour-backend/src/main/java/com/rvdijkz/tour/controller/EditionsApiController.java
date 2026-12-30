package com.rvdijkz.tour.controller;

import com.rvdijkz.tour.api.controller.EditionsApi;
import com.rvdijkz.tour.api.model.Edition;
import com.rvdijkz.tour.api.model.Participant;
import com.rvdijkz.tour.api.model.PlayerDetail;
import com.rvdijkz.tour.api.model.PublishedFinalResults;
import com.rvdijkz.tour.api.model.PublishedStageResult;
import com.rvdijkz.tour.api.model.Rider;
import com.rvdijkz.tour.api.model.RiderSort;
import com.rvdijkz.tour.api.model.Standings;
import com.rvdijkz.tour.domain.FinalResult;
import com.rvdijkz.tour.domain.RiderOrder;
import com.rvdijkz.tour.service.EditionService;
import com.rvdijkz.tour.service.ParticipantService;
import com.rvdijkz.tour.service.ParticipantService.ParticipantEntry;
import com.rvdijkz.tour.service.StandingsService;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class EditionsApiController implements EditionsApi {

    private final EditionService editionService;
    private final ParticipantService participantService;
    private final StandingsService standingsService;

    public EditionsApiController(
        EditionService editionService, ParticipantService participantService, StandingsService standingsService
    ) {
        this.editionService = editionService;
        this.participantService = participantService;
        this.standingsService = standingsService;
    }

    @Override
    public ResponseEntity<List<Edition>> listEditions() {
        return ResponseEntity.ok(editionService.listEditions().stream().map(ApiMapper::toApi).toList());
    }

    @Override
    public ResponseEntity<Edition> getEdition(UUID editionId) {
        return ResponseEntity.ok(ApiMapper.toApi(editionService.getEdition(editionId)));
    }

    @Override
    public ResponseEntity<List<Rider>> listRiders(UUID editionId, RiderSort sort) {
        RiderOrder order = sort == null ? RiderOrder.GAME_NUMBER : RiderOrder.valueOf(sort.name());
        return ResponseEntity.ok(editionService.listRiders(editionId, order).stream().map(ApiMapper::toApi).toList());
    }

    @Override
    public ResponseEntity<List<Participant>> listParticipants(UUID editionId) {
        return ResponseEntity.ok(participantService.listParticipants(editionId).stream()
            .map(EntryMapper::toParticipant)
            .toList());
    }

    @Override
    public ResponseEntity<Standings> getStandings(UUID editionId) {
        return ResponseEntity.ok(ResultMapper.toApi(editionId, standingsService.getStandings(editionId)));
    }

    @Override
    public ResponseEntity<PlayerDetail> getPlayerDetail(UUID editionId, UUID playerId) {
        ParticipantEntry participant = participantService.getParticipant(editionId, playerId);
        return ResponseEntity.ok(
            EntryMapper.toDetail(participant, standingsService.getPlayerScore(editionId, playerId)));
    }

    @Override
    public ResponseEntity<List<PublishedStageResult>> listPublishedStageResults(UUID editionId) {
        Set<Integer> doublePointsStages = editionService.getEdition(editionId).edition().doublePointsStages();
        Map<UUID, com.rvdijkz.tour.domain.Rider> riders = editionService.ridersById(editionId);
        return ResponseEntity.ok(standingsService.listPublishedStages(editionId).stream()
            .map(stage -> new PublishedStageResult()
                .stageNumber(stage.stageNumber())
                .doublePoints(doublePointsStages.contains(stage.stageNumber()))
                .result(ResultMapper.toApi(stage, riders)))
            .toList());
    }

    @Override
    public ResponseEntity<PublishedFinalResults> getPublishedFinalResults(UUID editionId) {
        FinalResult result = standingsService.getPublishedFinal(editionId);
        return ResponseEntity.ok(new PublishedFinalResults()
            .result(ResultMapper.toApi(result, editionService.ridersById(editionId))));
    }
}
