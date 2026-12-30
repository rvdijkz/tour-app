package com.rvdijkz.tour.repository;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface EditionJpaRepository extends JpaRepository<EditionEntity, UUID> {

    List<EditionEntity> findAllByOrderByYearDesc();

    Optional<EditionEntity> findFirstByOrderByYearDesc();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select e from EditionEntity e where e.id = :id")
    Optional<EditionEntity> findForUpdate(@Param("id") UUID id);
}
