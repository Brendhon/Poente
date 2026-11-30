package com.poente.api.places.domain;

import java.util.List;

/**
 * A Google Places photo reference. The name expires and the provider's terms bar storing it, so it
 * lives only in the short-TTL details cache, never in an activity snapshot or API response.
 */
public record PlacePhoto(String name, Integer widthPx, Integer heightPx, List<Author> authors) {

    /** Photos kept per place; each one shown is a billed media request. */
    public static final int LIMIT = 3;

    /** Credit the provider requires next to the photo. */
    public record Author(String displayName, String uri) {}

    public PlacePhoto {
        if (name == null || name.isBlank()) {
            throw new IllegalArgumentException("name must not be blank");
        }
        authors = authors == null ? List.of() : List.copyOf(authors);
    }
}
