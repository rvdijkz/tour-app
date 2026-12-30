package com.rvdijkz.tour.controller;

import com.rvdijkz.tour.api.controller.AdminResultsApi;
import com.rvdijkz.tour.api.model.FinalResultsInput;
import com.rvdijkz.tour.api.model.SavedFinalResults;
import com.rvdijkz.tour.api.model.SavedStageInput;
import com.rvdijkz.tour.api.model.StageInput;
import com.rvdijkz.tour.api.model.StageStatus;
import com.rvdijkz.tour.domain.SavedFinalResult;
import com.rvdijkz.tour.domain.SavedStage;
import com.rvdijkz.tour.security.SecurityExpressions;
import com.rvdijkz.tour.service.EditionService;
import com.rvdijkz.tour.service.ResultService;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.RestController;

@RestController
@PreAuthorize(SecurityExpressions.ADMINISTRATOR)
public class AdminResultsApiController implements AdminResultsApi {

    private final ResultService resultService;
    private final EditionService editionService;

    public AdminResultsApiController(ResultService resultService, EditionService editionService) {
        this.resultService = resultService;
        this.editionService = editionService;
    }

    @Override
    public ResponseEntity<List<StageStatus>> listStageStatuses(UUID editionId) {
        return ResponseEntity.ok(resultService.listStages(editionId).stream().map(ResultMapper::toApi).toList());
    }

    @Override
    public ResponseEntity<SavedStageInput> getStageInput(UUID editionId, Integer stageNumber) {
        SavedStage saved = resultService.getSavedStage(editionId, stageNumber);
        return ResponseEntity.ok(new SavedStageInput()
            .stage(ResultMapper.toApi(resultService.getStage(editionId, stageNumber)))
            .input(ResultMapper.toApi(saved.result(), editionService.ridersById(editionId)))
            .savedAt(saved.savedAt().atOffset(ZoneOffset.UTC)));
    }

    @Override
    public ResponseEntity<StageStatus> saveAndCalculateStage(
        UUID editionId, Integer stageNumber, StageInput stageInput
    ) {
        return ResponseEntity.ok(ResultMapper.toApi(resultService.saveAndCalculateStage(
            editionId, stageNumber, ResultMapper.toDomain(stageInput))));
    }

    @Override
    public ResponseEntity<StageStatus> retryStageCalculation(UUID editionId, Integer stageNumber) {
        return ResponseEntity.ok(ResultMapper.toApi(resultService.retryStage(editionId, stageNumber)));
    }

    @Override
    public ResponseEntity<SavedFinalResults> getFinalResultsInput(UUID editionId) {
        return ResponseEntity.ok(toApi(editionId, resultService.getSavedFinal(editionId)));
    }

    @Override
    public ResponseEntity<SavedFinalResults> saveAndCalculateFinalResults(
        UUID editionId, FinalResultsInput finalResultsInput
    ) {
        return ResponseEntity.ok(toApi(editionId, resultService.saveAndCalculateFinal(
            editionId, ResultMapper.toDomain(finalResultsInput))));
    }

    private SavedFinalResults toApi(UUID editionId, SavedFinalResult saved) {
        return new SavedFinalResults()
            .input(ResultMapper.toApi(saved.result(), editionService.ridersById(editionId)))
            .status(ResultMapper.toApi(saved.status()))
            .savedAt(saved.savedAt().atOffset(ZoneOffset.UTC));
    }
}
