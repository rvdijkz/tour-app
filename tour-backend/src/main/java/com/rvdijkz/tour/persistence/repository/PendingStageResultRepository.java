package com.rvdijkz.tour.persistence.repository;

import com.rvdijkz.tour.persistence.entity.PendingStageResultEntity;
import com.rvdijkz.tour.persistence.entity.StageResultId;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PendingStageResultRepository extends JpaRepository<PendingStageResultEntity, StageResultId> {

    Optional<PendingStageResultEntity> findByEditionIdAndStageNumber(Long editionId, Integer stageNumber);

    Optional<PendingStageResultEntity> findTopByEditionIdOrderByStageNumberDesc(Long editionId);

    boolean existsByEditionId(Long editionId);
}

