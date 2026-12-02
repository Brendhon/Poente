package com.poente.api.trips.domain;

import java.util.Locale;

public enum ActivityStatus {
    IDEA,
    QUOTED,
    CHOSEN,
    BOOKED;

    public String wireValue() {
        return name().toLowerCase(Locale.ROOT);
    }

    public static ActivityStatus fromWire(String value) {
        for (ActivityStatus status : values()) {
            if (status.wireValue().equals(value)) return status;
        }
        throw new InvalidActivityException("Invalid activity status");
    }
}
