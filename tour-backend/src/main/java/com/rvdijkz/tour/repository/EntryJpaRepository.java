package com.rvdijkz.tour.repository;

import com.rvdijkz.tour.domain.EntryKind;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

interface EntryJpaRepository extends JpaRepository<EntryVersionEntity, UUID> {

    Optional<EntryVersionEntity> findByEditionIdAndPlayerIdAndKind(UUID editionId, UUID playerId, EntryKind kind);

    List<EntryVersionEntity> findByEditionIdAndKind(UUID editionId, EntryKind kind);
}
