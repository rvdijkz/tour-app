package com.rvdijkz.tour.service;

import com.rvdijkz.tour.domain.Edition;
import com.rvdijkz.tour.domain.ErrorCode;
import com.rvdijkz.tour.domain.Rider;
import com.rvdijkz.tour.domain.RiderImportRules;
import com.rvdijkz.tour.domain.RuleViolationException;
import com.rvdijkz.tour.domain.port.EditionProgress;
import com.rvdijkz.tour.domain.port.EditionStore;
import com.rvdijkz.tour.domain.port.RiderSheetReader;
import com.rvdijkz.tour.domain.port.RiderStore;
import java.io.InputStream;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class RiderImportService {

    private final EditionStore editions;
    private final RiderStore riders;
    private final EditionProgress progress;
    private final RiderSheetReader sheetReader;

    public RiderImportService(
        EditionStore editions, RiderStore riders, EditionProgress progress, RiderSheetReader sheetReader
    ) {
        this.editions = editions;
        this.riders = riders;
        this.progress = progress;
        this.sheetReader = sheetReader;
    }

    @Transactional
    public int importRiders(UUID editionId, InputStream spreadsheet) {
        Edition edition = editions.findByIdForUpdate(editionId)
            .orElseThrow(() -> new RuleViolationException(ErrorCode.NOT_FOUND, "Edition not found"));
        requireImportAllowed(edition);
        List<Rider> imported = RiderImportRules.toRiders(editionId, sheetReader.read(spreadsheet));
        riders.replaceAll(editionId, imported);
        return imported.size();
    }

    private void requireImportAllowed(Edition edition) {
        boolean active = editions.findLatest().map(latest -> latest.id().equals(edition.id())).orElse(false);
        if (!active) {
            throw new RuleViolationException(ErrorCode.EDITION_READ_ONLY, "Historical editions cannot be changed");
        }
        // Predictions and results also refer to riders, so replacing the list would destroy them
        if (progress.hasSavedTeam(edition.id())
            || progress.hasSavedPrediction(edition.id())
            || progress.hasSavedStage(edition.id())) {
            throw new RuleViolationException(ErrorCode.RIDER_IMPORT_BLOCKED,
                "Riders cannot be imported after a team, prediction or stage result has been saved");
        }
    }
}
