package com.rvdijkz.tour.repository;

import com.rvdijkz.tour.domain.Rider;
import com.rvdijkz.tour.domain.port.RiderStore;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Repository;

@Repository
class JpaRiderStore implements RiderStore {

    private final RiderJpaRepository repository;

    JpaRiderStore(RiderJpaRepository repository) {
        this.repository = repository;
    }

    @Override
    public List<Rider> findByEdition(UUID editionId) {
        return repository.findByEditionId(editionId).stream().map(RiderEntity::toDomain).toList();
    }

    @Override
    public void replaceAll(UUID editionId, List<Rider> riders) {
        repository.deleteByEdition(editionId);
        repository.saveAll(riders.stream().map(RiderEntity::from).toList());
    }
}
