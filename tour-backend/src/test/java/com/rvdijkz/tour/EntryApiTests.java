package com.rvdijkz.tour;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class EntryApiTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    private UUID edition;
    /** Fourteen riders of value 9 for positions 1-11 and 10 for reserves; all French except the last. */
    private List<UUID> riders;

    @BeforeEach
    void createEditionWithRiders() {
        emptyDatabase();
        edition = UUID.randomUUID();
        jdbc.update("INSERT INTO edition (id, edition_year, entry_deadline, reserve_budget, position11_nationality)"
            + " VALUES (?, 2027, ?, 20, 'FRA')", edition, timestamp(1));
        riders = new ArrayList<>();
        for (int number = 1; number <= 15; number++) {
            UUID rider = UUID.randomUUID();
            int value = number == 12 || number == 13 ? 10 : 9;
            jdbc.update("INSERT INTO rider (id, edition_id, name, game_number, race_bib_number, rider_value,"
                + " nationality) VALUES (?, ?, ?, ?, ?, ?, ?)",
                rider, edition, "Rider " + number, number, number, value, number == 15 ? "NED" : "FRA");
            riders.add(rider);
        }
    }

    @AfterEach
    void emptyDatabase() {
        for (String table : new String[] {"entry_team_rider", "entry_prediction", "entry_version", "player",
            "stage_result", "rider", "edition_double_points_stage", "edition"}) {
            jdbc.update("DELETE FROM " + table);
        }
    }

    @Test
    void incompleteDraftIsSavedButCannotBeSubmitted() throws Exception {
        String draft = "{\"teamName\":\"Half\",\"team\":[" + pick(1, 0) + "],\"predictions\":[]}";

        saveDraft(draft).andExpect(status().isOk())
            .andExpect(jsonPath("$.draft.teamName").value("Half"))
            .andExpect(jsonPath("$.submitted").doesNotExist())
            .andExpect(jsonPath("$.draftViolations").isNotEmpty());
        submit(draft).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("ENTRY_INVALID"));
    }

    @Test
    void duplicateRiderIsRejectedEvenInADraft() throws Exception {
        saveDraft("{\"team\":[" + pick(1, 0) + "," + pick(2, 0) + "],\"predictions\":[]}")
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    void budgetAndNationalityRulesBlockSubmission() throws Exception {
        // 11 x 9 = 99 and reserves 10 + 10 = 20 are exactly within budget
        submit(entry("Valid", 0)).andExpect(status().isOk()).andExpect(jsonPath("$.unsubmittedChanges").value(false));

        submit(entry("Dutch at 11", 14)).andExpect(jsonPath("$.errors[0].message")
            .value("Position 11 requires a FRA rider"));

        jdbc.update("UPDATE rider SET rider_value = 11 WHERE game_number IN (1, 12)");
        submit(entry("Expensive", 0)).andExpect(jsonPath("$.errors.length()").value(2));
    }

    @Test
    void laterDraftAndFailedSubmissionKeepTheAcceptedEntry() throws Exception {
        submit(entry("Version A", 0)).andExpect(status().isOk());

        saveDraft("{\"teamName\":\"Draft B\",\"team\":[],\"predictions\":[]}")
            .andExpect(jsonPath("$.submitted.teamName").value("Version A"))
            .andExpect(jsonPath("$.unsubmittedChanges").value(true));
        submit("{\"team\":[],\"predictions\":[]}").andExpect(status().isBadRequest());

        mockMvc.perform(get("/me/editions/{id}/entry", edition))
            .andExpect(jsonPath("$.draft.teamName").value("Draft B"))
            .andExpect(jsonPath("$.submitted.teamName").value("Version A"));
    }

    @Test
    void entriesBecomePublicAtTheDeadlineAndThenClose() throws Exception {
        submit(entry("Secret", 0)).andExpect(status().isOk());
        mockMvc.perform(get("/editions/{id}/participants", edition)).andExpect(jsonPath("$").isEmpty());
        String player = jdbc.queryForObject("SELECT CAST(id AS VARCHAR(36)) FROM player", String.class);
        mockMvc.perform(get("/editions/{id}/players/{player}", edition, player)).andExpect(status().isNotFound());

        jdbc.update("UPDATE edition SET entry_deadline = ?", timestamp(-1));

        mockMvc.perform(get("/editions/{id}/participants", edition))
            .andExpect(jsonPath("$[0].teamName").value("Secret"));
        mockMvc.perform(get("/editions/{id}/players/{player}", edition, player))
            .andExpect(jsonPath("$.entry.team.length()").value(14))
            .andExpect(jsonPath("$.entry.predictions.length()").value(15));
        saveDraft(entry("Late", 0)).andExpect(jsonPath("$.code").value("ENTRY_CLOSED"));
    }

    @Test
    void noEntryBeforeADeadlineIsSet() throws Exception {
        jdbc.update("UPDATE edition SET entry_deadline = NULL");

        saveDraft(entry("Early", 0)).andExpect(jsonPath("$.code").value("ENTRY_DEADLINE_NOT_SET"));
    }

    /** A complete entry; {@code position11} is the index of the rider in that position. */
    private String entry(String teamName, int position11) {
        List<String> team = new ArrayList<>();
        for (int position = 1; position <= 14; position++) {
            int index = position - 1;
            if (position11 != 0 && position == 11) {
                index = position11;
            }
            team.add(pick(position, index));
        }
        List<String> predictions = new ArrayList<>();
        for (String classification : new String[] {"GENERAL", "POINTS", "MOUNTAINS"}) {
            for (int place = 1; place <= 5; place++) {
                predictions.add("{\"classification\":\"" + classification + "\",\"place\":" + place
                    + ",\"riderId\":\"" + riders.get(place - 1) + "\"}");
            }
        }
        return "{\"playerName\":\"Rob\",\"teamName\":\"" + teamName + "\",\"predictedFinisherCount\":150,"
            + "\"team\":[" + String.join(",", team) + "],"
            + "\"predictions\":[" + String.join(",", predictions) + "]}";
    }

    private String pick(int position, int riderIndex) {
        return "{\"position\":" + position + ",\"riderId\":\"" + riders.get(riderIndex) + "\"}";
    }

    private ResultActions saveDraft(String json) throws Exception {
        return mockMvc.perform(put("/me/editions/{id}/entry/draft", edition)
            .contentType(MediaType.APPLICATION_JSON).content(json));
    }

    private ResultActions submit(String json) throws Exception {
        return mockMvc.perform(post("/me/editions/{id}/entry/submission", edition)
            .contentType(MediaType.APPLICATION_JSON).content(json));
    }

    private Timestamp timestamp(int daysFromNow) {
        return Timestamp.from(Instant.now().plus(daysFromNow, ChronoUnit.DAYS));
    }
}
