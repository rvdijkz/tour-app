package com.rvdijkz.tour;

import static org.assertj.core.api.Assertions.assertThat;

import com.rvdijkz.tour.api.error.ApiException;
import com.rvdijkz.tour.api.model.CreateEditionRequest;
import com.rvdijkz.tour.api.model.UpdateReserveBudgetRequest;
import com.rvdijkz.tour.application.AdminApiService;
import com.rvdijkz.tour.application.EditionLifecycle;
import com.rvdijkz.tour.persistence.entity.StageResultEntity;
import com.rvdijkz.tour.persistence.repository.EditionRepository;
import com.rvdijkz.tour.persistence.repository.StageResultRepository;
import com.rvdijkz.tour.persistence.value.PlacedBibData;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.support.TransactionTemplate;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:edition-concurrency;MODE=PostgreSQL;DB_CLOSE_DELAY=-1;LOCK_TIMEOUT=10000",
    "spring.datasource.driver-class-name=org.h2.Driver",
    "spring.datasource.username=sa",
    "spring.datasource.password="
})
@ActiveProfiles("test")
class EditionConcurrencyTests {
    @Autowired private AdminApiService admin;
    @Autowired private EditionLifecycle lifecycle;
    @Autowired private EditionRepository editions;
    @Autowired private StageResultRepository stages;
    @Autowired private TransactionTemplate transactions;

    @Test
    void activationSerializesConcurrentCreatesAndHistoricalWrites() throws Exception {
        StageResultEntity finalStage = new StageResultEntity();
        finalStage.setEditionId(1L);
        finalStage.setStageNumber(21);
        finalStage.setFinishers(List.of(new PlacedBibData(1, 1)));
        finalStage.setLastFive(List.of(new PlacedBibData(25, 25)));
        finalStage.setYellowRaceBib(1);
        finalStage.setPointsRaceBib(2);
        finalStage.setMountainsRaceBib(3);
        finalStage.setWhiteRaceBib(4);
        finalStage.setWithdrawals(List.of());
        finalStage.setSavedAt(OffsetDateTime.now());
        finalStage.setCalculatedAt(OffsetDateTime.now());
        finalStage.setPublished(true);
        stages.saveAndFlush(finalStage);

        var executor = Executors.newFixedThreadPool(3);
        CountDownLatch locked = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        CountDownLatch competitorsReady = new CountDownLatch(2);
        try {
            var create = executor.submit(() -> transactions.execute(status -> {
                lifecycle.lock();
                locked.countDown();
                await(release);
                return admin.createEdition(new CreateEditionRequest(2027)).getEditionId();
            }));
            assertThat(locked.await(5, TimeUnit.SECONDS)).isTrue();
            var duplicate = executor.submit(() -> {
                competitorsReady.countDown();
                try {
                    admin.createEdition(new CreateEditionRequest(2027));
                    return "created";
                } catch (ApiException exception) {
                    return exception.getCode();
                }
            });
            var historicalWrite = executor.submit(() -> {
                competitorsReady.countDown();
                try {
                    admin.updateReserveBudget(1L, new UpdateReserveBudgetRequest(99));
                    return "updated";
                } catch (ApiException exception) {
                    return exception.getCode();
                }
            });
            assertThat(competitorsReady.await(5, TimeUnit.SECONDS)).isTrue();
            release.countDown();
            assertThat(create.get(10, TimeUnit.SECONDS)).isEqualTo(2L);
            assertThat(duplicate.get(10, TimeUnit.SECONDS)).isEqualTo("DUPLICATE_EDITION_YEAR");
            assertThat(historicalWrite.get(10, TimeUnit.SECONDS)).isEqualTo("HISTORICAL_EDITION_READ_ONLY");
            assertThat(editions.count()).isEqualTo(2);
            assertThat(editions.findById(1L).orElseThrow().getReserveBudget()).isEqualTo(20);
            assertThat(editions.findById(2L).orElseThrow().getEntryDeadline()).isNull();
        } finally {
            release.countDown();
            executor.shutdownNow();
        }
    }

    private static void await(CountDownLatch latch) {
        try {
            if (!latch.await(5, TimeUnit.SECONDS)) throw new IllegalStateException("Timed out waiting for test synchronization");
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(exception);
        }
    }
}
