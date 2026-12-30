package com.rvdijkz.tour.domain.port;

import com.rvdijkz.tour.domain.Player;

public interface CurrentPlayer {

    Player get();

    boolean isAdministrator();
}
