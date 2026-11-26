package com.poente.api.places.domain;

/** Validated circular geographic bias or restriction area. */
public record GeoCircle(double latitude, double longitude, double radiusMeters) {

    public static final double MIN_LATITUDE = -90.0;
    public static final double MAX_LATITUDE = 90.0;
    public static final double MIN_LONGITUDE = -180.0;
    public static final double MAX_LONGITUDE = 180.0;
    public static final double MIN_RADIUS_METERS = 1.0;
    public static final double MAX_RADIUS_METERS = 50_000.0;

    public GeoCircle {
        if (!Double.isFinite(latitude) || latitude < MIN_LATITUDE || latitude > MAX_LATITUDE) {
            throw new InvalidPlaceQueryException("latitude must be between -90 and 90");
        }
        if (!Double.isFinite(longitude) || longitude < MIN_LONGITUDE || longitude > MAX_LONGITUDE) {
            throw new InvalidPlaceQueryException("longitude must be between -180 and 180");
        }
        if (!Double.isFinite(radiusMeters)
                || radiusMeters < MIN_RADIUS_METERS
                || radiusMeters > MAX_RADIUS_METERS) {
            throw new InvalidPlaceQueryException("radius must be between 1 and 50000 meters");
        }
    }
}
