package com.rvdijkz.tour.domain.port;

import com.rvdijkz.tour.domain.Edition;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface EditionStore {

    /** Newest year first. */
    List<Edition> findAll();

    Optional<Edition> findById(UUID id);

    /** Locks the edition until the transaction ends, so checks and changes cannot interleave. */
    Optional<Edition> findByIdForUpdate(UUID id);

    Optional<Edition> findLatest();

    void save(Edition edition);
}
