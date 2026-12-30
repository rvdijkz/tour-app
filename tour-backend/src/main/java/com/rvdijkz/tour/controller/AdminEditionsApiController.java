package com.rvdijkz.tour.controller;

import com.rvdijkz.tour.api.controller.AdminEditionsApi;
import com.rvdijkz.tour.api.model.CreateEditionRequest;
import com.rvdijkz.tour.api.model.Edition;
import com.rvdijkz.tour.api.model.RiderImportResult;
import com.rvdijkz.tour.api.model.UpdateEditionSettingsRequest;
import com.rvdijkz.tour.domain.SettingsChange;
import com.rvdijkz.tour.security.SecurityExpressions;
import com.rvdijkz.tour.service.EditionService;
import com.rvdijkz.tour.service.RiderImportService;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@PreAuthorize(SecurityExpressions.ADMINISTRATOR)
public class AdminEditionsApiController implements AdminEditionsApi {

    private final EditionService editionService;
    private final RiderImportService riderImportService;

    public AdminEditionsApiController(EditionService editionService, RiderImportService riderImportService) {
        this.editionService = editionService;
        this.riderImportService = riderImportService;
    }

    @Override
    public ResponseEntity<Edition> createEdition(CreateEditionRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(ApiMapper.toApi(editionService.createEdition(request.getYear())));
    }

    @Override
    public ResponseEntity<Edition> updateEditionSettings(UUID editionId, UpdateEditionSettingsRequest request) {
        Set<Integer> stages = request.getDoublePointsStages() == null
            ? null
            : request.getDoublePointsStages().stream().collect(Collectors.toSet());
        SettingsChange change = new SettingsChange(
            request.getEntryDeadline() == null ? null : request.getEntryDeadline().toInstant(),
            request.getReserveBudget(),
            request.getPosition11Nationality(),
            stages);
        return ResponseEntity.ok(ApiMapper.toApi(editionService.updateSettings(editionId, change)));
    }

    @Override
    public ResponseEntity<RiderImportResult> importRiders(UUID editionId, MultipartFile file) {
        try (InputStream spreadsheet = file.getInputStream()) {
            int imported = riderImportService.importRiders(editionId, spreadsheet);
            return ResponseEntity.ok(new RiderImportResult().importedCount(imported));
        } catch (IOException exception) {
            throw new UncheckedIOException(exception);
        }
    }
}
