package com.rvdijkz.tour.domain.port;

import com.rvdijkz.tour.domain.Player;
import java.util.Optional;

public interface PlayerStore {

    Optional<Player> findByUsername(String username);

    Optional<Player> findByIdentitySubject(String subject);

    Player create(String username);
}
