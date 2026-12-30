package com.rvdijkz.tour.domain;

import java.util.Locale;
import java.util.Set;

/** The IOC country codes, as used in cycling. Some differ from ISO 3166, such as NED, GER and SUI. */
public final class NationalityCodes {

    private static final Set<String> CODES = Set.of("""
        AFG ALB ALG AND ANG ANT ARG ARM ARU ASA AUS AUT AZE BAH BAN BAR BDI BEL BEN BER BHU BIH BIZ BLR
        BOL BOT BRA BRN BRU BUL BUR CAF CAM CAN CAY CGO CHA CHI CHN CIV CMR COD COK COL COM CPV CRC CRO
        CUB CYP CZE DEN DJI DMA DOM ECU EGY ERI ESA ESP EST ETH FIJ FIN FRA FSM GAB GAM GBR GBS GEO GEQ
        GER GHA GRE GRN GUA GUI GUM GUY HAI HKG HON HUN INA IND IRI IRL IRQ ISL ISR ISV ITA IVB JAM JOR
        JPN KAZ KEN KGZ KIR KOR KOS KSA KUW LAO LAT LBA LBN LBR LCA LES LIE LTU LUX MAD MAR MAS MAW MDA
        MDV MEX MGL MHL MKD MLI MLT MNE MON MOZ MRI MTN MYA NAM NCA NED NEP NGR NIG NOR NRU NZL OMA PAK
        PAN PAR PER PHI PLE PLW PNG POL POR PRK PUR QAT ROU RSA RUS RWA SAM SEN SEY SGP SKN SLE SLO SMR
        SOL SOM SRB SRI SSD STP SUD SUI SUR SVK SWE SWZ SYR TAN TGA THA TJK TKM TLS TOG TTO TUN TUR TUV
        UAE UGA UKR URU USA UZB VAN VEN VIE VIN YEM ZAM ZIM
        """.trim().split("\\s+"));

    private NationalityCodes() {
    }

    public static boolean isValid(String code) {
        return code != null && CODES.contains(code.toUpperCase(Locale.ROOT));
    }
}
