package com.rvdijkz.tour.repository;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface RiderJpaRepository extends JpaRepository<RiderEntity, UUID> {

    List<RiderEntity> findByEditionId(UUID editionId);

    // A bulk delete runs immediately, so re-imported numbers do not collide with the old rows
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from RiderEntity r where r.editionId = :editionId")
    void deleteByEdition(@Param("editionId") UUID editionId);
}
