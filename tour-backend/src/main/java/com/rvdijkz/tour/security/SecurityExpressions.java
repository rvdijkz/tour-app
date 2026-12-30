package com.rvdijkz.tour.security;

/** Method security is only enabled in the prod profile. */
public final class SecurityExpressions {

    public static final String ADMINISTRATOR =
        "hasAuthority(@environment.getProperty('tour.security.admin-authority'))";

    private SecurityExpressions() {
    }
}
