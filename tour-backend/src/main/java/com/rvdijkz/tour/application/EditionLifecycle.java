package com.rvdijkz.tour.application;

import com.rvdijkz.tour.api.error.ApiException;
import com.rvdijkz.tour.persistence.entity.EditionEntity;
import com.rvdijkz.tour.persistence.repository.EditionRepository;
import jakarta.persistence.EntityManager;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class EditionLifecycle {
    private final EntityManager entityManager;
    private final EditionRepository editions;

    public EditionLifecycle(EntityManager entityManager, EditionRepository editions) {
        this.entityManager = entityManager;
        this.editions = editions;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void lock() {
        entityManager.createNativeQuery("select id from edition_lifecycle_lock where id = 1 for update").getSingleResult();
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public EditionEntity requireActive(long editionId) {
        lock();
        EditionEntity edition = editions.findById(editionId)
            .orElseThrow(() -> ApiException.notFound("EDITION_NOT_FOUND", "Requested edition was not found."));
        EditionEntity active = editions.findTopByOrderByYearDescIdDesc().orElseThrow();
        if (!edition.getId().equals(active.getId())) {
            throw ApiException.conflict("HISTORICAL_EDITION_READ_ONLY", "Historical editions are read-only.");
        }
        return edition;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public long nextId() {
        return entityManager.createQuery("select coalesce(max(e.id), 0) + 1 from EditionEntity e", Long.class)
            .getSingleResult();
    }
}
