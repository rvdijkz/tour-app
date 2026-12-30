package com.rvdijkz.tour;

import com.rvdijkz.tour.domain.port.ResultStore;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doCallRealMethod;
import static org.mockito.Mockito.doThrow;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** One player whose team has rider n in position n; the expected totals are worked out by hand. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ResultApiTests {

    /** 58 placing + 20 position bonus + 3 for position 11 - 5 for the kluns in place 14. */
    private static final int PLAIN_STAGE = 76;
    private static final int YELLOW = 3;
    /** As above, but rider 3 withdraws and everyone behind moves up a place; includes yellow. */
    private static final int WITHDRAWAL_STAGE = 60;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbc;

    @MockitoSpyBean
    private ResultStore resultStore;

    private UUID edition;
    private List<UUID> riders;

    @BeforeEach
    void createClosedEditionWithOneEntry() throws Exception {
        emptyDatabase();
        edition = UUID.randomUUID();
        jdbc.update("INSERT INTO edition (id, edition_year, entry_deadline, reserve_budget, position11_nationality)"
            + " VALUES (?, 2027, ?, 20, 'FRA')", edition, Timestamp.from(Instant.now().plus(1, ChronoUnit.DAYS)));
        riders = new ArrayList<>();
        for (int number = 1; number <= 30; number++) {
            UUID rider = UUID.randomUUID();
            // Bib numbers differ from game numbers, as after the official renumbering
            jdbc.update("INSERT INTO rider (id, edition_id, name, game_number, race_bib_number, rider_value,"
                + " nationality) VALUES (?, ?, ?, ?, ?, 5, 'FRA')", rider, edition, "Rider " + number, number,
                100 + number);
            riders.add(rider);
        }
        submitEntry();
        jdbc.update("UPDATE edition SET entry_deadline = ?", Timestamp.from(Instant.now().minusSeconds(60)));
    }

    @AfterEach
    void emptyDatabase() {
        for (String table : new String[] {"prediction_score", "final_result_rider", "final_result", "score_line",
            "applied_substitution", "stage_result_rider", "stage_result", "entry_team_rider", "entry_prediction",
            "entry_version", "player", "rider", "edition_double_points_stage", "edition"}) {
            jdbc.update("DELETE FROM " + table);
        }
    }

    @Test
    void savingPublishesStandingsAndHistory() throws Exception {
        expectStandings().andExpect(jsonPath("$.throughStage").doesNotExist()).andExpect(jsonPath("$.rows").isEmpty());

        save(1, plainStage()).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("PUBLISHED"));
        save(2, withdrawalStage()).andExpect(jsonPath("$.status").value("PUBLISHED"));

        expectTotal(2, PLAIN_STAGE + WITHDRAWAL_STAGE);
        String player = jdbc.queryForObject("SELECT CAST(id AS VARCHAR(36)) FROM player", String.class);
        mockMvc.perform(get("/editions/{id}/players/{player}", edition, player))
            .andExpect(jsonPath("$.rank").value(1))
            .andExpect(jsonPath("$.stages[1].points").value(WITHDRAWAL_STAGE))
            .andExpect(jsonPath("$.stages[1].cumulativePoints").value(PLAIN_STAGE + WITHDRAWAL_STAGE))
            .andExpect(jsonPath("$.stages[1].substitutions[0].position").value(3))
            .andExpect(jsonPath("$.stages[1].substitutions[0].replacement.gameNumber").value(12))
            .andExpect(jsonPath("$.stages[1].substitutions[0].scoresFromStage").value(3));
        mockMvc.perform(get("/editions/{id}/stages", edition))
            .andExpect(jsonPath("$[1].result.withdrawals[0]").value(103));
    }

    @Test
    void failedCorrectionKeepsPublishedOutcomeUntilRetrySucceeds() throws Exception {
        save(1, plainStage());
        save(2, withdrawalStage());
        doThrow(new IllegalStateException("simulated")).when(resultStore).publishStage(any(), any(), any());

        save(2, plainStage()).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("FAILED"));

        expectTotal(2, PLAIN_STAGE + WITHDRAWAL_STAGE);
        mockMvc.perform(get("/admin/editions/{id}/stages/2", edition))
            .andExpect(jsonPath("$.input.withdrawals").isEmpty());
        save(3, plainStage()).andExpect(jsonPath("$.code").value("STAGE_LOCKED"));

        doCallRealMethod().when(resultStore).publishStage(any(), any(), any());
        for (int attempt = 0; attempt < 2; attempt++) {
            mockMvc.perform(post("/admin/editions/{id}/stages/2/calculation", edition))
                .andExpect(jsonPath("$.status").value("PUBLISHED"));
            expectTotal(2, 2 * PLAIN_STAGE + YELLOW);
        }
    }

    @Test
    void stagesMustBeEnteredInOrderAfterTheDeadline() throws Exception {
        save(2, plainStage()).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("STAGE_LOCKED"));
        save(22, plainStage()).andExpect(status().isBadRequest());
        save(1, plainStage());
        save(2, plainStage());
        save(1, plainStage()).andExpect(jsonPath("$.code").value("STAGE_LOCKED"));
        mockMvc.perform(get("/admin/editions/{id}/stages", edition))
            .andExpect(jsonPath("$.length()").value(21))
            .andExpect(jsonPath("$[0].editable").value(false))
            .andExpect(jsonPath("$[1].editable").value(true))
            .andExpect(jsonPath("$[2].editable").value(true))
            .andExpect(jsonPath("$[3].editable").value(false));
    }

    @Test
    void noResultsWhileEntryIsOpen() throws Exception {
        jdbc.update("UPDATE edition SET entry_deadline = ?", Timestamp.from(Instant.now().plusSeconds(600)));

        save(1, plainStage()).andExpect(jsonPath("$.code").value("STAGE_LOCKED"));
    }

    @Test
    void invalidInputIsNotSaved() throws Exception {
        // 1 is only a game number, 101 is in the top 20 and also withdraws
        save(1, stage(range(101, 120), 1, "101")).andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
            .andExpect(jsonPath("$.errors.length()").value(2));
        save(1, stage(range(101, 119), 101, "")).andExpect(status().isBadRequest());

        mockMvc.perform(get("/admin/editions/{id}/stages/1", edition)).andExpect(status().isNotFound());
    }

    @Test
    void withdrawnRiderCannotReturn() throws Exception {
        save(1, withdrawalStage());

        save(2, plainStage()).andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.errors[0].message").value("Rider 103 withdrew earlier"));
    }

    @Test
    void finalResultsAddPredictionPointsOnce() throws Exception {
        String finalResults = "{\"general\":[101,102,103,104,105],\"points\":[105,104,103,102,101],"
            + "\"mountains\":[126,127,128,129,130],\"finisherCount\":30}";
        saveFinal(finalResults).andExpect(jsonPath("$.code").value("FINAL_STAGE_NOT_PUBLISHED"));
        for (int stage = 1; stage <= 21; stage++) {
            save(stage, plainStage()).andExpect(jsonPath("$.status").value("PUBLISHED"));
        }
        int stagePoints = 21 * PLAIN_STAGE + 20 * YELLOW;
        expectTotal(21, stagePoints).andExpect(jsonPath("$.finalStandings").value(false));

        for (int attempt = 0; attempt < 2; attempt++) {
            saveFinal(finalResults).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("PUBLISHED"));
            // General exact: 5 x 4. Points reversed: 5 x 3 + 1 for the middle one. Mountains: none.
            expectTotal(21, stagePoints + 20 + 16).andExpect(jsonPath("$.finalStandings").value(true));
        }
        mockMvc.perform(get("/editions/{id}/final-results", edition))
            .andExpect(jsonPath("$.result.finisherCount").value(30));
        saveFinal(finalResults.replace("130]", "999]")).andExpect(status().isBadRequest());
        saveFinal(finalResults.replace(",\"finisherCount\":30", "")).andExpect(status().isBadRequest());
    }

    private String plainStage() {
        return stage(range(101, 120), 101, "");
    }

    private String withdrawalStage() {
        return stage("101,102," + range(104, 121), 101, "103");
    }

    private String stage(String finishers, int yellow, String withdrawals) {
        return "{\"finishers\":[" + finishers + "],\"lastFinishers\":[130,129,128,127,126],"
            + "\"yellowJersey\":" + yellow + ",\"greenJersey\":122,\"polkaDotJersey\":123,\"whiteJersey\":124,"
            + "\"withdrawals\":[" + withdrawals + "]}";
    }

    private String range(int first, int last) {
        return IntStream.rangeClosed(first, last).mapToObj(String::valueOf).collect(Collectors.joining(","));
    }

    private ResultActions save(int stage, String json) throws Exception {
        return mockMvc.perform(put("/admin/editions/{id}/stages/{stage}", edition, stage)
            .contentType(MediaType.APPLICATION_JSON).content(json));
    }

    private ResultActions saveFinal(String json) throws Exception {
        return mockMvc.perform(put("/admin/editions/{id}/final-results", edition)
            .contentType(MediaType.APPLICATION_JSON).content(json));
    }

    private ResultActions expectStandings() throws Exception {
        return mockMvc.perform(get("/editions/{id}/standings", edition)).andExpect(status().isOk());
    }

    private ResultActions expectTotal(int throughStage, int points) throws Exception {
        return expectStandings()
            .andExpect(jsonPath("$.throughStage").value(throughStage))
            .andExpect(jsonPath("$.rows[0].points").value(points));
    }

    private void submitEntry() throws Exception {
        String team = IntStream.rangeClosed(1, 14)
            .mapToObj(position -> "{\"position\":" + position + ",\"riderId\":\"" + riders.get(position - 1) + "\"}")
            .collect(Collectors.joining(","));
        List<String> predictions = new ArrayList<>();
        for (String classification : new String[] {"GENERAL", "POINTS", "MOUNTAINS"}) {
            for (int place = 1; place <= 5; place++) {
                predictions.add("{\"classification\":\"" + classification + "\",\"place\":" + place
                    + ",\"riderId\":\"" + riders.get(place - 1) + "\"}");
            }
        }
        mockMvc.perform(post("/me/editions/{id}/entry/submission", edition)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"playerName\":\"Rob\",\"teamName\":\"Team\",\"predictedFinisherCount\":28,"
                    + "\"team\":[" + team + "],\"predictions\":[" + String.join(",", predictions) + "]}"))
            .andExpect(status().isOk());
    }
}
