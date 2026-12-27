package com.rvdijkz.tour;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.rvdijkz.tour.persistence.entity.StageResultEntity;
import com.rvdijkz.tour.persistence.repository.EditionRepository;
import com.rvdijkz.tour.persistence.repository.RiderRepository;
import com.rvdijkz.tour.persistence.repository.StageResultRepository;
import com.rvdijkz.tour.persistence.value.PlacedBibData;
import java.io.ByteArrayOutputStream;
import java.time.OffsetDateTime;
import java.util.List;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

@EnabledIfEnvironmentVariable(named = "TOUR_ISOLATED_POSTGRES_URL", matches = ".+")
@SpringBootTest
@ActiveProfiles("dev")
@AutoConfigureMockMvc
class EditionPostgresIntegrationTests {
    @Autowired private MockMvc mockMvc;
    @Autowired private StageResultRepository stages;
    @Autowired private EditionRepository editions;
    @Autowired private RiderRepository riders;

    @DynamicPropertySource
    static void isolatedDatabase(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> System.getenv("TOUR_ISOLATED_POSTGRES_URL"));
        registry.add("spring.datasource.username", () -> System.getenv("TOUR_ISOLATED_POSTGRES_USER"));
        registry.add("spring.datasource.password", () -> System.getenv("TOUR_ISOLATED_POSTGRES_PASSWORD"));
        registry.add("spring.datasource.driver-class-name", () -> "org.postgresql.Driver");
        registry.add("spring.jpa.database-platform", () -> "org.hibernate.dialect.PostgreSQLDialect");
        registry.add("spring.liquibase.url", () -> System.getenv("TOUR_ISOLATED_POSTGRES_URL"));
        registry.add("spring.liquibase.user", () -> System.getenv("TOUR_ISOLATED_POSTGRES_USER"));
        registry.add("spring.liquibase.password", () -> System.getenv("TOUR_ISOLATED_POSTGRES_PASSWORD"));
    }

    @Test
    void migratedDatabasePreservesOldEditionAndCommitsNewOne() throws Exception {
        long originalRiders = riders.findByEditionIdOrderByGameRiderNumberAsc(1L).size();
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

        mockMvc.perform(post("/admin/editions").contentType("application/json").content("{\"year\":2027}"))
            .andExpect(status().isCreated()).andExpect(jsonPath("$.editionId").value(2));
        mockMvc.perform(get("/editions/1")).andExpect(status().isOk()).andExpect(jsonPath("$.isActive").value(false));
        mockMvc.perform(get("/editions/2")).andExpect(status().isOk()).andExpect(jsonPath("$.isActive").value(true));
        assertThat(editions.count()).isEqualTo(2);
        assertThat(editions.findById(2L).orElseThrow().getEntryDeadline()).isNull();
        assertThat(riders.findByEditionIdOrderByGameRiderNumberAsc(1L)).hasSize((int) originalRiders);
        assertThat(riders.findByEditionIdOrderByGameRiderNumberAsc(2L)).isEmpty();
        mockMvc.perform(multipart("/admin/editions/2/riders/import").file(workbook()))
            .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("ACCEPTED"))
            .andExpect(jsonPath("$.rowsProcessed").value(1));
        assertThat(riders.findByEditionIdOrderByGameRiderNumberAsc(2L)).singleElement()
            .satisfies(rider -> assertThat(rider.getName()).isEqualTo("New Rider"));
        assertThat(riders.findByEditionIdOrderByGameRiderNumberAsc(1L)).hasSize((int) originalRiders);
    }

    private MockMultipartFile workbook() throws Exception {
        try (XSSFWorkbook workbook = new XSSFWorkbook(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            var sheet = workbook.createSheet("Riders");
            var header = sheet.createRow(0);
            var columns = List.of("gameRiderNumber", "name", "value", "nationality");
            for (int index = 0; index < columns.size(); index++) header.createCell(index).setCellValue(columns.get(index));
            var row = sheet.createRow(1);
            row.createCell(0).setCellValue(1);
            row.createCell(1).setCellValue("New Rider");
            row.createCell(2).setCellValue(10);
            row.createCell(3).setCellValue("FRA");
            workbook.write(output);
            return new MockMultipartFile("file", "riders.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", output.toByteArray());
        }
    }
}

