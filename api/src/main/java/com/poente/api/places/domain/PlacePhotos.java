package com.poente.api.places.domain;

import java.util.List;

/**
 * Photos resolved for one request. {@code budgetExhausted} means the monthly photo budget stopped
 * the resolution, so the list holds only what was resolved before the cap.
 */
public record PlacePhotos(List<PlacePhotoImage> photos, boolean budgetExhausted) {

    public PlacePhotos {
        photos = photos == null ? List.of() : List.copyOf(photos);
    }
}
