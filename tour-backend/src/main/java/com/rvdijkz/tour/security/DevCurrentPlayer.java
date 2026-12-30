package com.rvdijkz.tour.security;

import com.rvdijkz.tour.domain.Player;
import com.rvdijkz.tour.domain.port.CurrentPlayer;
import com.rvdijkz.tour.domain.port.PlayerStore;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/** Without sign-in, every request acts as one configured player who is also administrator. */
@Component
@Profile({ "dev", "test" })
class DevCurrentPlayer implements CurrentPlayer {

    private final PlayerStore players;
    private final String username;

    DevCurrentPlayer(PlayerStore players, @Value("${tour.dev.username:devplayer}") String username) {
        this.players = players;
        this.username = username;
    }

    @Override
    public Player get() {
        return players.findByUsername(username).orElseGet(() -> players.create(username));
    }

    @Override
    public boolean isAdministrator() {
        return true;
    }
}
