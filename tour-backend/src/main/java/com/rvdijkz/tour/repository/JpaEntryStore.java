package com.rvdijkz.tour.repository;

import com.rvdijkz.tour.domain.EntryKind;
import com.rvdijkz.tour.domain.EntryVersion;
import com.rvdijkz.tour.domain.port.EntryStore;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Repository;

@Repository
class JpaEntryStore implements EntryStore {

    private final EntryJpaRepository repository;

    JpaEntryStore(EntryJpaRepository repository) {
        this.repository = repository;
    }

    @Override
    public Optional<EntryVersion> find(UUID editionId, UUID playerId, EntryKind kind) {
        return repository.findByEditionIdAndPlayerIdAndKind(editionId, playerId, kind)
            .map(EntryVersionEntity::toDomain);
    }

    @Override
    public List<EntryVersion> findAll(UUID editionId, EntryKind kind) {
        return repository.findByEditionIdAndKind(editionId, kind).stream().map(EntryVersionEntity::toDomain).toList();
    }

    @Override
    public void replace(EntryVersion version) {
        repository.findByEditionIdAndPlayerIdAndKind(version.editionId(), version.playerId(), version.kind())
            .ifPresent(existing -> {
                repository.delete(existing);
                // Delete first, otherwise the insert collides with the unique constraints
                repository.flush();
            });
        repository.saveAndFlush(EntryVersionEntity.from(version));
    }
}
