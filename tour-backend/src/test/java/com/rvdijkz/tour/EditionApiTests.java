package com.rvdijkz.tour;

import com.jayway.jsonpath.JsonPath;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class EditionApiTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    @BeforeEach
    @AfterEach
    void emptyDatabase() {
        for (String table : new String[] {"entry_team_rider", "entry_prediction", "entry_version", "player",
            "stage_result", "rider", "edition_double_points_stage", "edition"}) {
            jdbc.update("DELETE FROM " + table);
        }
    }

    @Test
    void firstEditionGetsDefaults() throws Exception {
        create(2027).andExpect(status().isCreated())
            .andExpect(jsonPath("$.active").value(true))
            .andExpect(jsonPath("$.settings.reserveBudget").value(20))
            .andExpect(jsonPath("$.settings.position11Nationality").value("FRA"))
            .andExpect(jsonPath("$.settings.doublePointsStages").isEmpty())
            .andExpect(jsonPath("$.settings.entryDeadline").doesNotExist());
    }

    @Test
    void successorRequiresLaterYearAndPublishedFinalStage() throws Exception {
        UUID first = createId(2027);
        settings(first, "{\"reserveBudget\":25,\"doublePointsStages\":[4,9]}").andExpect(status().isOk());

        create(2027).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("EDITION_YEAR_NOT_LATER"));
        create(2028).andExpect(jsonPath("$.code").value("PREVIOUS_EDITION_NOT_FINISHED"));
        saveStage(first, 21, "FAILED");
        create(2028).andExpect(jsonPath("$.code").value("PREVIOUS_EDITION_NOT_FINISHED"));
        jdbc.update("UPDATE stage_result SET status = 'PUBLISHED'");

        create(2030).andExpect(status().isCreated())
            .andExpect(jsonPath("$.settings.reserveBudget").value(25))
            .andExpect(jsonPath("$.settings.doublePointsStages[1]").value(9))
            .andExpect(jsonPath("$.settings.entryDeadline").doesNotExist());
        settings(first, "{\"reserveBudget\":30}").andExpect(jsonPath("$.code").value("EDITION_READ_ONLY"));
    }

    @Test
    void omittedSettingsStayUnchanged() throws Exception {
        UUID id = createId(2027);
        settings(id, "{\"doublePointsStages\":[4]}").andExpect(status().isOk());

        settings(id, "{\"reserveBudget\":22}")
            .andExpect(jsonPath("$.settings.doublePointsStages[0]").value(4));
        settings(id, "{\"reserveBudget\":2.5}").andExpect(status().isBadRequest());
    }

    @Test
    void reopeningKeepsDoublePointsLockedAndStopsAfterFirstStage() throws Exception {
        UUID id = createId(2027);
        passDeadline(id);
        String future = "\"" + Instant.now().plus(1, ChronoUnit.DAYS) + "\"";

        settings(id, "{\"doublePointsStages\":[5]}").andExpect(jsonPath("$.code").value("SETTING_LOCKED"));
        settings(id, "{\"entryDeadline\":" + future + "}")
            .andExpect(jsonPath("$.settings.entryOpen").value(true))
            .andExpect(jsonPath("$.settings.doublePointsLocked").value(true));

        passDeadline(id);
        saveStage(id, 1, "PENDING");
        settings(id, "{\"entryDeadline\":" + future + "}")
            .andExpect(jsonPath("$.code").value("REOPENING_NOT_ALLOWED"));
    }

    @Test
    void importsRidersAndSortsThem() throws Exception {
        UUID id = createId(2027);

        upload(id, new Object[] {"Second", 2, 5, "ned"}, new Object[] {"First", 1, 86, "FRA"})
            .andExpect(status().isOk()).andExpect(jsonPath("$.importedCount").value(2));

        mockMvc.perform(get("/editions/{id}/riders", id))
            .andExpect(jsonPath("$[0].name").value("First"))
            .andExpect(jsonPath("$[0].raceBibNumber").value(1));
        mockMvc.perform(get("/editions/{id}/riders?sort=VALUE", id))
            .andExpect(jsonPath("$[0].name").value("Second"))
            .andExpect(jsonPath("$[0].nationality").value("NED"));
    }

    @Test
    void oneInvalidRowRejectsTheWholeImport() throws Exception {
        UUID id = createId(2027);
        upload(id, new Object[] {"Kept", 7, 10, "FRA"}).andExpect(status().isOk());

        upload(id, new Object[] {"Good", 1, 10, "FRA"}, new Object[] {"Bad", 1, 2.5, "FR"})
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("RIDER_IMPORT_INVALID"))
            .andExpect(jsonPath("$.errors.length()").value(3))
            .andExpect(jsonPath("$.errors[0].row").value(3));

        mockMvc.perform(get("/editions/{id}/riders", id))
            .andExpect(jsonPath("$.length()").value(1))
            .andExpect(jsonPath("$[0].name").value("Kept"));
    }

    @Test
    void onlyStandardNationalityCodesAreAccepted() throws Exception {
        UUID id = createId(2027);

        for (String code : new String[] {"ITA", "NED", "BEL", "SLO"}) {
            settings(id, "{\"position11Nationality\":\"" + code + "\"}")
                .andExpect(jsonPath("$.settings.position11Nationality").value(code));
        }
        settings(id, "{\"position11Nationality\":\"XYZ\"}").andExpect(status().isBadRequest());
        upload(id, new Object[] {"Rider", 1, 10, "NLD"}).andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.errors[0].field").value("Nationality"));
    }

    @Test
    void savedPredictionBlocksImport() throws Exception {
        UUID id = createId(2027);
        upload(id, new Object[] {"Rider", 1, 10, "FRA"}).andExpect(status().isOk());
        settings(id, "{\"entryDeadline\":\"" + Instant.now().plus(1, ChronoUnit.DAYS) + "\"}");
        String riders = mockMvc.perform(get("/editions/{id}/riders", id)).andReturn().getResponse().getContentAsString();
        mockMvc.perform(put("/me/editions/{id}/entry/draft", id).contentType(MediaType.APPLICATION_JSON)
                .content("{\"team\":[],\"predictions\":[{\"classification\":\"GENERAL\",\"place\":1,\"riderId\":\""
                    + JsonPath.read(riders, "$[0].id") + "\"}]}"))
            .andExpect(status().isOk());

        upload(id, new Object[] {"Other", 2, 10, "FRA"}).andExpect(jsonPath("$.code").value("RIDER_IMPORT_BLOCKED"));
    }

    @Test
    void savedDraftTeamBlocksImportAndTeamRules() throws Exception {
        UUID id = createId(2027);
        upload(id, new Object[] {"Rider", 1, 10, "FRA"}).andExpect(status().isOk());
        saveDraftWithOneRider(id);

        upload(id, new Object[] {"Other", 2, 10, "FRA"}).andExpect(jsonPath("$.code").value("RIDER_IMPORT_BLOCKED"));
        settings(id, "{\"position11Nationality\":\"NED\"}").andExpect(jsonPath("$.code").value("SETTING_LOCKED"));
    }

    private ResultActions create(int year) throws Exception {
        return mockMvc.perform(post("/admin/editions")
            .contentType(MediaType.APPLICATION_JSON).content("{\"year\":" + year + "}"));
    }

    private UUID createId(int year) throws Exception {
        String body = create(year).andReturn().getResponse().getContentAsString();
        return UUID.fromString(JsonPath.read(body, "$.id"));
    }

    private ResultActions settings(UUID id, String json) throws Exception {
        return mockMvc.perform(patch("/admin/editions/{id}/settings", id)
            .contentType(MediaType.APPLICATION_JSON).content(json));
    }

    private ResultActions upload(UUID id, Object[]... riders) throws Exception {
        MockMultipartFile file = new MockMultipartFile("file", "riders.xlsx", null, workbook(riders));
        return mockMvc.perform(multipart("/admin/editions/{id}/rider-import", id).file(file));
    }

    private byte[] workbook(Object[][] riders) throws IOException {
        try (XSSFWorkbook workbook = new XSSFWorkbook(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            Sheet sheet = workbook.createSheet();
            write(sheet.createRow(0), new Object[] {"Name", "Number", "Value", "Nationality"});
            for (int index = 0; index < riders.length; index++) {
                write(sheet.createRow(index + 1), riders[index]);
            }
            workbook.write(output);
            return output.toByteArray();
        }
    }

    private void write(Row row, Object[] values) {
        for (int column = 0; column < values.length; column++) {
            if (values[column] instanceof Number number) {
                row.createCell(column).setCellValue(number.doubleValue());
            } else {
                row.createCell(column).setCellValue(values[column].toString());
            }
        }
    }

    private void passDeadline(UUID id) {
        jdbc.update("UPDATE edition SET entry_deadline = ? WHERE id = ?",
            Timestamp.from(Instant.now().minus(1, ChronoUnit.HOURS)), id);
    }

    private void saveStage(UUID editionId, int stage, String status) {
        jdbc.update("INSERT INTO stage_result (edition_id, stage_number, status, saved_at) VALUES (?, ?, ?, ?)",
            editionId, stage, status, Timestamp.from(Instant.now()));
    }

    private void saveDraftWithOneRider(UUID editionId) throws Exception {
        settings(editionId, "{\"entryDeadline\":\"" + Instant.now().plus(1, ChronoUnit.DAYS) + "\"}");
        String body = mockMvc.perform(get("/editions/{id}/riders", editionId))
            .andReturn().getResponse().getContentAsString();
        saveDraft(editionId, "[{\"position\":1,\"riderId\":\"" + JsonPath.read(body, "$[0].id") + "\"}]");
        // Clearing the team again must not release the locks
        saveDraft(editionId, "[]");
    }

    private void saveDraft(UUID editionId, String team) throws Exception {
        mockMvc.perform(put("/me/editions/{id}/entry/draft", editionId)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"team\":" + team + ",\"predictions\":[]}"))
            .andExpect(status().isOk());
    }
}
