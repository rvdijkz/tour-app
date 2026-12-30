package com.rvdijkz.tour.repository;

import com.rvdijkz.tour.domain.Player;
import com.rvdijkz.tour.domain.port.PlayerStore;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
class JdbcPlayerStore implements PlayerStore {

    private static final String SELECT = "SELECT id, username FROM player WHERE ";

    private final JdbcTemplate jdbcTemplate;

    JdbcPlayerStore(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Override
    public Optional<Player> findByUsername(String username) {
        return findOne(SELECT + "username = ?", username);
    }

    @Override
    public Optional<Player> findByIdentitySubject(String subject) {
        return findOne(SELECT + "identity_subject = ?", subject);
    }

    @Override
    public Player findOrCreate(String username) {
        return findByUsername(username).orElseGet(() -> {
            jdbcTemplate.update("INSERT INTO player (id, username) VALUES (?, ?) ON CONFLICT DO NOTHING",
                UUID.randomUUID(), username);
            // Read back, because another request may have created the player first
            return findByUsername(username).orElseThrow();
        });
    }

    private Optional<Player> findOne(String query, String argument) {
        return jdbcTemplate.query(query,
                (row, number) -> new Player(row.getObject("id", UUID.class), row.getString("username")), argument)
            .stream()
            .findFirst();
    }
}
