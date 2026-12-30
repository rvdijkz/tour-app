package com.rvdijkz.tour.domain.port;

import com.rvdijkz.tour.domain.Player;
import java.util.Optional;

public interface PlayerStore {

    Optional<Player> findByUsername(String username);

    Optional<Player> findByIdentitySubject(String subject);

    /** Safe when several requests ask for the same new player at once. */
    Player findOrCreate(String username);
}
