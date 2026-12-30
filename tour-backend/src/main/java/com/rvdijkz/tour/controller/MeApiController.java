package com.rvdijkz.tour.controller;

import com.rvdijkz.tour.api.controller.MeApi;
import com.rvdijkz.tour.api.model.EntryData;
import com.rvdijkz.tour.api.model.Me;
import com.rvdijkz.tour.api.model.MyEntry;
import com.rvdijkz.tour.domain.Player;
import com.rvdijkz.tour.domain.port.CurrentPlayer;
import com.rvdijkz.tour.service.EntryService;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.RestController;

@RestController
@PreAuthorize("isAuthenticated()")
public class MeApiController implements MeApi {

    private final CurrentPlayer currentPlayer;
    private final EntryService entryService;

    public MeApiController(CurrentPlayer currentPlayer, EntryService entryService) {
        this.currentPlayer = currentPlayer;
        this.entryService = entryService;
    }

    @Override
    public ResponseEntity<Me> getMe() {
        Player player = currentPlayer.get();
        return ResponseEntity.ok(new Me()
            .playerId(player.id())
            .username(player.username())
            .administrator(currentPlayer.isAdministrator()));
    }

    @Override
    public ResponseEntity<MyEntry> getMyEntry(UUID editionId) {
        return ResponseEntity.ok(EntryMapper.toApi(entryService.getEntry(editionId, currentPlayer.get().id())));
    }

    @Override
    public ResponseEntity<MyEntry> saveMyDraft(UUID editionId, EntryData entryData) {
        return ResponseEntity.ok(EntryMapper.toApi(
            entryService.saveDraft(editionId, currentPlayer.get().id(), EntryMapper.toDomain(entryData))));
    }

    @Override
    public ResponseEntity<MyEntry> submitMyEntry(UUID editionId, EntryData entryData) {
        return ResponseEntity.ok(EntryMapper.toApi(
            entryService.submit(editionId, currentPlayer.get().id(), EntryMapper.toDomain(entryData))));
    }
}
