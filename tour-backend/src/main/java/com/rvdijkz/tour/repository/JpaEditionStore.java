package com.rvdijkz.tour.repository;

import com.rvdijkz.tour.domain.Edition;
import com.rvdijkz.tour.domain.port.EditionStore;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Repository;

@Repository
class JpaEditionStore implements EditionStore {

    private final EditionJpaRepository repository;

    JpaEditionStore(EditionJpaRepository repository) {
        this.repository = repository;
    }

    @Override
    public List<Edition> findAll() {
        return repository.findAllByOrderByYearDesc().stream().map(EditionEntity::toDomain).toList();
    }

    @Override
    public Optional<Edition> findById(UUID id) {
        return repository.findById(id).map(EditionEntity::toDomain);
    }

    @Override
    public Optional<Edition> findByIdForUpdate(UUID id) {
        return repository.findForUpdate(id).map(EditionEntity::toDomain);
    }

    @Override
    public Optional<Edition> findLatest() {
        return repository.findFirstByOrderByYearDesc().map(EditionEntity::toDomain);
    }

    @Override
    public void save(Edition edition) {
        repository.save(EditionEntity.from(edition));
    }
}
