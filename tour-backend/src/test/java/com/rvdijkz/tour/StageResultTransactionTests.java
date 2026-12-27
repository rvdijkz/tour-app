package com.rvdijkz.tour;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.Mockito.doCallRealMethod;
import static org.mockito.Mockito.doThrow;

import com.rvdijkz.tour.api.model.AdminStageResultResponse;
import com.rvdijkz.tour.api.model.BibPlacement;
import com.rvdijkz.tour.api.model.ClassificationPrediction;
import com.rvdijkz.tour.api.model.ClassificationType;
import com.rvdijkz.tour.api.model.JerseyLeaders;
import com.rvdijkz.tour.api.model.SaveEntryDraftRequest;
import com.rvdijkz.tour.api.model.SavePredictionsRequest;
import com.rvdijkz.tour.api.model.SaveStageResultRequest;
import com.rvdijkz.tour.application.AdminApiService;
import com.rvdijkz.tour.application.PlayerApiService;
import com.rvdijkz.tour.application.StageScoringService;
import com.rvdijkz.tour.persistence.entity.StageHistoryEntity;
import com.rvdijkz.tour.persistence.repository.PendingStageResultRepository;
import com.rvdijkz.tour.persistence.repository.StageHistoryRepository;
import com.rvdijkz.tour.persistence.repository.StageResultRepository;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@ActiveProfiles("test")
@Transactional(propagation = Propagation.NOT_SUPPORTED)
class StageResultTransactionTests {

    private static final long EDITION_ID = 1L;
    private static final String TEST_DATASOURCE_URL =
        "jdbc:h2:mem:stage-transaction-tests;MODE=PostgreSQL;DB_CLOSE_DELAY=-1;DB_CLOSE_ON_EXIT=FALSE";

    @Autowired
    private PlayerApiService playerApiService;

    @Autowired
    private AdminApiService adminApiService;

    @Autowired
    private PendingStageResultRepository pendingStageResultRepository;

    @Autowired
    private StageResultRepository stageResultRepository;

    @Autowired
    private StageHistoryRepository stageHistoryRepository;

    @MockitoSpyBean
    private StageScoringService stageScoringService;

    @DynamicPropertySource
    static void registerTestProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> TEST_DATASOURCE_URL);
        registry.add("spring.datasource.driver-class-name", () -> "org.h2.Driver");
        registry.add("spring.datasource.username", () -> "sa");
        registry.add("spring.datasource.password", () -> "");
        registry.add("spring.liquibase.url", () -> TEST_DATASOURCE_URL);
        registry.add("spring.liquibase.user", () -> "sa");
        registry.add("spring.liquibase.password", () -> "");
    }

    @Test
    void committedCorrectionSurvivesCalculationRollbackAndCanBeRetried() {
        playerApiService.saveEntryDraft(EDITION_ID, validEntryDraftRequest());
        playerApiService.savePredictions(EDITION_ID, validPredictionsRequest());
        playerApiService.submitEntry(EDITION_ID);
        adminApiService.saveStageResult(EDITION_ID, 1, validStageResultRequest());
        adminApiService.calculateStage(EDITION_ID, 1);

        int publishedPoints = stageHistoryRepository.findByEditionIdAndPlayerIdAndStage(EDITION_ID, 1L, 1)
            .orElseThrow().getStagePoints();
        SaveStageResultRequest correction = correctedStageResultRequest();
        AdminStageResultResponse savedCorrection = adminApiService.correctStageResult(EDITION_ID, 1, correction);
        assertThat(savedCorrection.getState()).isEqualTo(AdminStageResultResponse.StateEnum.PENDING_CALCULATION);

        doThrow(new IllegalStateException("Simulated calculation failure"))
            .doCallRealMethod()
            .when(stageScoringService)
            .calculateStageScore(any(), any(), any(), any(), anyBoolean());

        assertThatThrownBy(() -> adminApiService.calculateStage(EDITION_ID, 1))
            .isInstanceOf(IllegalStateException.class)
            .hasMessage("Simulated calculation failure");

        assertThat(pendingStageResultRepository.findByEditionIdAndStageNumber(EDITION_ID, 1))
            .get()
            .extracting(pending -> pending.getFinishers().get(2).place())
            .isEqualTo(20);
        assertThat(stageResultRepository.findByEditionIdAndStageNumber(EDITION_ID, 1))
            .get()
            .satisfies(published -> assertThat(published.getPublished()).isTrue());
        assertThat(stageHistoryRepository.findByEditionIdAndPlayerIdAndStage(EDITION_ID, 1L, 1))
            .get()
            .extracting(StageHistoryEntity::getStagePoints)
            .isEqualTo(publishedPoints);

        adminApiService.calculateStage(EDITION_ID, 1);

        assertThat(pendingStageResultRepository.findByEditionIdAndStageNumber(EDITION_ID, 1)).isEmpty();
        assertThat(stageResultRepository.findByEditionIdAndStageNumber(EDITION_ID, 1))
            .get()
            .satisfies(published -> {
                assertThat(published.getPublished()).isTrue();
                assertThat(published.getFinishers().get(2).place()).isEqualTo(20);
            });
        assertThat(stageHistoryRepository.findByEditionIdAndPlayerIdAndStage(EDITION_ID, 1L, 1))
            .get()
            .extracting(StageHistoryEntity::getStagePoints)
            .isNotEqualTo(publishedPoints);
    }

    private SaveEntryDraftRequest validEntryDraftRequest() {
        return new SaveEntryDraftRequest("Transaction Test Team")
            .riderIds(List.of(3L, 4L, 5L, 6L, 7L, 8L, 9L, 10L, 12L, 13L, 11L, 16L, 17L, 18L))
            .finisherCountPrediction(150);
    }

    private SavePredictionsRequest validPredictionsRequest() {
        return new SavePredictionsRequest(List.of(
            new ClassificationPrediction(ClassificationType.GENERAL, List.of(3L, 4L, 5L, 6L, 7L)),
            new ClassificationPrediction(ClassificationType.POINTS, List.of(8L, 9L, 10L, 11L, 12L)),
            new ClassificationPrediction(ClassificationType.MOUNTAINS, List.of(13L, 14L, 15L, 16L, 17L))
        ));
    }

    private SaveStageResultRequest validStageResultRequest() {
        SaveStageResultRequest request = new SaveStageResultRequest(
            topFinishers(),
            lastFinishers(),
            new JerseyLeaders(1, 2, 3, 4)
        );
        request.setMostCombativeRaceBibNumber(5);
        request.setWithdrawals(List.of());
        return request;
    }

    private SaveStageResultRequest correctedStageResultRequest() {
        SaveStageResultRequest correction = validStageResultRequest();
        List<BibPlacement> finishers = new ArrayList<>(correction.getFinishers());
        finishers.set(2, new BibPlacement(3, 20));
        finishers.set(19, new BibPlacement(20, 3));
        correction.setFinishers(finishers);
        return correction;
    }

    private List<BibPlacement> topFinishers() {
        List<BibPlacement> finishers = new ArrayList<>();
        for (int place = 1; place <= 20; place++) {
            finishers.add(new BibPlacement(place, place));
        }
        return finishers;
    }

    private List<BibPlacement> lastFinishers() {
        return List.of(
            new BibPlacement(21, 21),
            new BibPlacement(22, 22),
            new BibPlacement(23, 23),
            new BibPlacement(24, 24),
            new BibPlacement(25, 25)
        );
    }
}



