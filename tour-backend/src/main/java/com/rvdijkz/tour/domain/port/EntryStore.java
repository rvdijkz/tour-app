package com.rvdijkz.tour.domain.port;

import com.rvdijkz.tour.domain.EntryKind;
import com.rvdijkz.tour.domain.EntryVersion;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface EntryStore {

    Optional<EntryVersion> find(UUID editionId, UUID playerId, EntryKind kind);

    List<EntryVersion> findAll(UUID editionId, EntryKind kind);

    /** Replaces the version of the same edition, player and kind. */
    void replace(EntryVersion version);
}
