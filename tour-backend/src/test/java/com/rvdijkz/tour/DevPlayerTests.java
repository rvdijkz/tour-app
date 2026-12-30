package com.rvdijkz.tour;

import com.rvdijkz.tour.domain.Player;
import com.rvdijkz.tour.domain.port.PlayerStore;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@ActiveProfiles("test")
class DevPlayerTests {

    private static final String USERNAME = "simultaneous";
    private static final int REQUESTS = 8;

    @Autowired
    private PlayerStore players;

    @Autowired
    private JdbcTemplate jdbc;

    @AfterEach
    void removePlayer() {
        jdbc.update("DELETE FROM player WHERE username = ?", USERNAME);
    }

    @Test
    void simultaneousFirstRequestsGetTheSamePlayer() throws Exception {
        CountDownLatch start = new CountDownLatch(1);
        Set<Player> found = new HashSet<>();
        try (ExecutorService executor = Executors.newFixedThreadPool(REQUESTS)) {
            List<Future<Player>> requests = new ArrayList<>();
            for (int request = 0; request < REQUESTS; request++) {
                requests.add(executor.submit(() -> {
                    start.await();
                    return players.findOrCreate(USERNAME);
                }));
            }
            start.countDown();
            for (Future<Player> request : requests) {
                found.add(request.get());
            }
        }

        assertThat(found).hasSize(1);
    }
}
