package com.rvdijkz.tour;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rvdijkz.tour.api.error.ApiException;
import com.rvdijkz.tour.api.model.ClassificationPrediction;
import com.rvdijkz.tour.api.model.ClassificationType;
import com.rvdijkz.tour.api.model.CreateEditionRequest;
import com.rvdijkz.tour.api.model.ImportStatus;
import com.rvdijkz.tour.api.model.SaveEntryDraftRequest;
import com.rvdijkz.tour.api.model.SavePredictionsRequest;
import com.rvdijkz.tour.application.AdminApiService;
import com.rvdijkz.tour.application.PlayerApiService;
import com.rvdijkz.tour.persistence.entity.StageResultEntity;
import com.rvdijkz.tour.persistence.repository.RiderRepository;
import com.rvdijkz.tour.persistence.repository.StageResultRepository;
import com.rvdijkz.tour.persistence.value.PlacedBibData;
import jakarta.persistence.EntityManager;
import java.io.ByteArrayOutputStream;
import java.time.OffsetDateTime;
import java.util.List;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:rider-import-tests;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
    "spring.datasource.driver-class-name=org.h2.Driver", "spring.datasource.username=sa", "spring.datasource.password="
})
@ActiveProfiles("test")
@AutoConfigureMockMvc(addFilters = false)
@Transactional
class RiderImportTests {
    @Autowired private AdminApiService admin;
    @Autowired private PlayerApiService player;
    @Autowired private RiderRepository riders;
    @Autowired private StageResultRepository stages;
    @Autowired private EntityManager entityManager;
    @Autowired private MockMvc mockMvc;

    @Test
    void importsRowsThroughTheMultipartEndpoint() throws Exception {
        var workbook = workbook(new RiderRow(3, "Updated Rider", 12, "nld"), new RiderRow(100, "New Rider", 20, "FRA"));
        mockMvc.perform(multipart("/admin/editions/1/riders/import").file(workbook))
            .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("ACCEPTED"))
            .andExpect(jsonPath("$.rowsProcessed").value(2));
        entityManager.flush();
        entityManager.clear();
        var imported = riders.findByEditionIdOrderByGameRiderNumberAsc(1L);
        assertThat(imported).hasSize(2);
        assertThat(imported.get(0).getId()).isEqualTo(3L);
        assertThat(imported.get(0).getNationality()).isEqualTo("NLD");
        assertThat(imported.get(1).getRaceBibNumber()).isEqualTo(100);
        assertThat(imported.get(1).getWithdrawn()).isFalse();
    }

    @Test
    void invalidRowsAreRejectedWithoutChangingExistingRiders() throws Exception {
        long before = riders.count();
        var workbook = workbook(new RiderRow(50, "Valid", 2, "FRA"), new RiderRow(50, "Invalid", 2.5, "FRA"));
        var response = admin.importRiders(1L, workbook);
        assertThat(response.getStatus()).isEqualTo(ImportStatus.REJECTED);
        assertThat(response.getRowsProcessed()).isZero();
        assertThat(response.getErrors()).isNotEmpty();
        assertThat(riders.count()).isEqualTo(before);
    }

    @Test
    void preservesPredictedRiderIdentityAndRejectsRemoval() throws Exception {
        player.savePredictions(1L, new SavePredictionsRequest(List.of(
            new ClassificationPrediction(ClassificationType.GENERAL, List.of(3L)))));
        assertThat(admin.importRiders(1L, workbook(new RiderRow(100, "Another", 10, "FRA"))).getStatus())
            .isEqualTo(ImportStatus.REJECTED);
        var response = admin.importRiders(1L, workbook(new RiderRow(3, "Retained", 10, "FRA")));
        assertThat(response.getStatus()).isEqualTo(ImportStatus.ACCEPTED);
        assertThat(riders.findByEditionIdOrderByGameRiderNumberAsc(1L).getFirst().getId()).isEqualTo(3L);
        assertThat(player.getCurrentPredictions(1L).getPredictions().getFirst().getRiderIds()).containsExactly(3L);
    }

    @Test
    void rejectsImportAfterTeamSave() throws Exception {
        player.saveEntryDraft(1L, new SaveEntryDraftRequest("Draft"));
        var file = workbook(new RiderRow(50, "Valid", 10, "FRA"));
        assertThatThrownBy(() -> admin.importRiders(1L, file))
            .isInstanceOf(ApiException.class).extracting(exception -> ((ApiException) exception).getCode())
            .isEqualTo("RIDER_IMPORT_LOCKED");
    }

    @Test
    void importsIntoNewActiveEditionWithoutChangingHistoricalRiders() throws Exception {
        StageResultEntity stage = new StageResultEntity();
        stage.setEditionId(1L);
        stage.setStageNumber(21);
        stage.setFinishers(List.of(new PlacedBibData(1, 1)));
        stage.setLastFive(List.of(new PlacedBibData(25, 25)));
        stage.setYellowRaceBib(1);
        stage.setPointsRaceBib(2);
        stage.setMountainsRaceBib(3);
        stage.setWhiteRaceBib(4);
        stage.setWithdrawals(List.of());
        stage.setSavedAt(OffsetDateTime.now());
        stage.setCalculatedAt(OffsetDateTime.now());
        stage.setPublished(true);
        stages.saveAndFlush(stage);
        long oldCount = riders.findByEditionIdOrderByGameRiderNumberAsc(1L).size();
        long newEditionId = admin.createEdition(new CreateEditionRequest(2027)).getEditionId();
        var file = workbook(new RiderRow(3, "New edition rider", 10, "FRA"));
        assertThat(admin.importRiders(newEditionId, file).getStatus()).isEqualTo(ImportStatus.ACCEPTED);
        assertThat(riders.findByEditionIdOrderByGameRiderNumberAsc(1L)).hasSize((int) oldCount);
        assertThat(riders.findByEditionIdOrderByGameRiderNumberAsc(newEditionId)).singleElement()
            .satisfies(rider -> assertThat(rider.getId()).isNotEqualTo(3L));
        assertThatThrownBy(() -> admin.importRiders(1L, file))
            .isInstanceOf(ApiException.class).extracting(exception -> ((ApiException) exception).getCode())
            .isEqualTo("HISTORICAL_EDITION_READ_ONLY");
    }

    private MockMultipartFile workbook(RiderRow... riders) throws Exception {
        try (XSSFWorkbook workbook = new XSSFWorkbook(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            var sheet = workbook.createSheet("Riders");
            var header = sheet.createRow(0);
            List<String> headers = List.of("gameRiderNumber", "name", "value", "nationality");
            for (int index = 0; index < headers.size(); index++) header.createCell(index).setCellValue(headers.get(index));
            for (int index = 0; index < riders.length; index++) {
                var row = sheet.createRow(index + 1);
                row.createCell(0).setCellValue(riders[index].number());
                row.createCell(1).setCellValue(riders[index].name());
                row.createCell(2).setCellValue(riders[index].value());
                row.createCell(3).setCellValue(riders[index].nationality());
            }
            workbook.write(output);
            return new MockMultipartFile("file", "riders.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", output.toByteArray());
        }
    }

    private record RiderRow(int number, String name, double value, String nationality) {}
}
