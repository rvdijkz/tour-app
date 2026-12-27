package com.rvdijkz.tour.api.controller;

import com.rvdijkz.tour.api.model.EditionSummary;
import com.rvdijkz.tour.api.model.EditionListResponse;
import com.rvdijkz.tour.api.model.PublishedFinalResults;
import com.rvdijkz.tour.api.model.PublishedStageResult;
import com.rvdijkz.tour.api.model.SubmittedEntryResponse;
import com.rvdijkz.tour.api.model.PlayerStandingDetail;
import com.rvdijkz.tour.api.model.RiderListResponse;
import com.rvdijkz.tour.api.model.StandingsResponse;
import com.rvdijkz.tour.application.PublicApiService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class PublicApiController implements PublicApi {

    private final PublicApiService publicApiService;

    public PublicApiController(PublicApiService publicApiService) {
        this.publicApiService = publicApiService;
    }

    @Override
    public ResponseEntity<EditionSummary> getCurrentEdition() {
        return ResponseEntity.ok(publicApiService.getCurrentEdition());
    }

    @Override
    public ResponseEntity<EditionListResponse> listEditions() {
        return ResponseEntity.ok(publicApiService.listEditions());
    }

    @Override
    public ResponseEntity<EditionSummary> getEdition(Long editionId) {
        return ResponseEntity.ok(publicApiService.getEditionSummary(editionId));
    }

    @Override
    public ResponseEntity<SubmittedEntryResponse> getSubmittedEntry(Long editionId, Long playerId) {
        return ResponseEntity.ok(publicApiService.getSubmittedEntry(editionId, playerId));
    }

    @Override
    public ResponseEntity<PublishedStageResult> getPublishedStageResult(Long editionId, Integer stageNumber) {
        return ResponseEntity.ok(publicApiService.getPublishedStageResult(editionId, stageNumber));
    }

    @Override
    public ResponseEntity<PublishedFinalResults> getPublishedFinalResults(Long editionId) {
        return ResponseEntity.ok(publicApiService.getPublishedFinalResults(editionId));
    }

    @Override
    public ResponseEntity<RiderListResponse> listRiders(Long editionId) {
        return ResponseEntity.ok(publicApiService.listRiders(editionId));
    }

    @Override
    public ResponseEntity<StandingsResponse> getStandings(Long editionId) {
        return ResponseEntity.ok(publicApiService.getStandings(editionId));
    }

    @Override
    public ResponseEntity<PlayerStandingDetail> getPlayerStandingDetail(Long editionId, Long playerId) {
        return ResponseEntity.ok(publicApiService.getPlayerStandingDetail(editionId, playerId));
    }
}

