package com.rvdijkz.tour.security;

public final class SecurityRoutePatterns {

    public static final String[] PUBLIC_ENDPOINTS = {
        "/health",
        "/actuator/health",
        "/actuator/info",
        "/swagger-ui/**",
        "/v3/api-docs/**",
        "/editions",
        "/editions/**"
    };

    public static final String[] PLAYER_ENDPOINTS = {
        "/me",
        "/me/**"
    };

    public static final String[] ADMIN_ENDPOINTS = {
        "/admin/**"
    };

    private SecurityRoutePatterns() {
    }
}
