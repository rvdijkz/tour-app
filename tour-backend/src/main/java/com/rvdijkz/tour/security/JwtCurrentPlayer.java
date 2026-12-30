package com.rvdijkz.tour.security;

import com.rvdijkz.tour.domain.ErrorCode;
import com.rvdijkz.tour.domain.Player;
import com.rvdijkz.tour.domain.RuleViolationException;
import com.rvdijkz.tour.domain.port.CurrentPlayer;
import com.rvdijkz.tour.domain.port.PlayerStore;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

@Component
@Profile("prod")
class JwtCurrentPlayer implements CurrentPlayer {

    private final PlayerStore players;
    private final String adminAuthority;

    JwtCurrentPlayer(PlayerStore players, @Value("${tour.security.admin-authority}") String adminAuthority) {
        this.players = players;
        this.adminAuthority = adminAuthority;
    }

    @Override
    public Player get() {
        return players.findByIdentitySubject(authentication().getName())
            .orElseThrow(() -> new RuleViolationException(ErrorCode.FORBIDDEN, "No player account for this sign-in"));
    }

    @Override
    public boolean isAdministrator() {
        return authentication().getAuthorities().stream()
            .anyMatch(authority -> authority.getAuthority().equals(adminAuthority));
    }

    private Authentication authentication() {
        return SecurityContextHolder.getContext().getAuthentication();
    }
}
