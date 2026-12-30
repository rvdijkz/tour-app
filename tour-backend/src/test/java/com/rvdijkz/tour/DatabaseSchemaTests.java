package com.rvdijkz.tour;

import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class DatabaseSchemaTests {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void riderValueLimitsAreInclusive() {
        UUID editionId = insertEdition(2027);

        assertThatCode(() -> insertRider(editionId, 1, 2)).doesNotThrowAnyException();
        assertThatCode(() -> insertRider(editionId, 2, 86)).doesNotThrowAnyException();
        assertThatThrownBy(() -> insertRider(editionId, 3, 87)).isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void riderNumbersAreUniquePerEditionOnly() {
        UUID firstEdition = insertEdition(2027);
        UUID secondEdition = insertEdition(2028);
        insertRider(firstEdition, 42, 10);

        assertThatCode(() -> insertRider(secondEdition, 42, 10)).doesNotThrowAnyException();
        assertThatThrownBy(() -> insertRider(firstEdition, 42, 10))
            .isInstanceOf(DataIntegrityViolationException.class);
    }

    private UUID insertEdition(int year) {
        UUID id = UUID.randomUUID();
        jdbcTemplate.update(
            "INSERT INTO edition (id, edition_year, reserve_budget, position11_nationality) VALUES (?, ?, 20, 'FRA')",
            id, year);
        return id;
    }

    private void insertRider(UUID editionId, int number, int value) {
        jdbcTemplate.update(
            "INSERT INTO rider (id, edition_id, name, game_number, race_bib_number, rider_value, nationality)"
                + " VALUES (?, ?, 'Rider', ?, ?, ?, 'FRA')",
            UUID.randomUUID(), editionId, number, number, value);
    }
}
