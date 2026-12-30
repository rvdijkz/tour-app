package com.rvdijkz.tour.domain;

import java.time.Instant;
import java.util.UUID;

public record EntryVersion(UUID editionId, UUID playerId, EntryKind kind, EntryData data, Instant savedAt) {
}
